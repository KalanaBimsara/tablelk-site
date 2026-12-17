// Sends a new order to the business WhatsApp as an alert with the order summary.
// Deploy with: supabase functions deploy order-notify --no-verify-jwt
//
// Called by the website after a cash-on-delivery or WhatsApp order is saved, and by
// payhere-notify when a card payment is confirmed. Each order is announced once: the first
// call claims the order (orders.whatsapp_notified_at), later calls do nothing. Cash-on-delivery
// and WhatsApp orders can only be announced within an hour of being placed, card orders only
// once they are paid, so the function cannot be used to resend old orders.
//
// Secrets (Supabase Dashboard → Edge Functions → Secrets, or `supabase secrets set NAME=value`):
//   WHATSAPP_ALERT_TO        number(s) that receive the alert, e.g. 94724613204 (comma-separated for several)
//   WHATSAPP_PROVIDER        "meta" or "callmebot". Optional: without it, Meta is used when its
//                            token is set, otherwise CallMeBot.
//   Meta WhatsApp Cloud API (official):
//     WHATSAPP_TOKEN            permanent access token of a System User
//     WHATSAPP_PHONE_NUMBER_ID  ID of the sending number in WhatsApp Manager
//     WHATSAPP_TEMPLATE         approved utility template name (default "new_order_alert")
//     WHATSAPP_TEMPLATE_LANG    template language code (default "en")
//     WHATSAPP_GRAPH_VERSION    Graph API version (default "v23.0")
//   CallMeBot (free, unofficial):
//     CALLMEBOT_APIKEY          the key CallMeBot sent to the first WHATSAPP_ALERT_TO number
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const FRESH_MS = 60 * 60 * 1000;
const REF = /^TLK-[0-9]{6}-[A-Z0-9]{5}$/;

const env = (name: string) => Deno.env.get(name)?.trim() || "";
const rupees = (n: unknown) => `Rs. ${Math.round(Number(n) || 0).toLocaleString("en-US")}`;
const METHOD: Record<string, string> = { card: "Card (paid)", cod: "Cash on delivery", whatsapp: "WhatsApp order" };

type Order = {
  id: string;
  order_ref: string;
  created_at: string;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  shipping_address: string | null;
  city: string | null;
  district: string | null;
  notes: string | null;
  items: { name?: string; color?: string; legs?: string; quantity?: number; price?: number }[] | null;
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: string;
  payment_status: string;
  deposit_amount: number | null;
  deposit_status: string | null;
  whatsapp_notified_at: string | null;
};

/** The parts of the alert, each one line of plain text. */
const summary = (o: Order) => {
  const items = (Array.isArray(o.items) ? o.items : [])
    .map((it) => {
      const finish = [it.color && `${it.color} top`, it.legs && `${it.legs} legs`].filter(Boolean).join(", ");
      return `${it.name || "Item"}${finish ? ` (${finish})` : ""} x ${it.quantity || 1}`;
    })
    .join("; ");
  let payment = METHOD[o.payment_method] || o.payment_method;
  if (o.deposit_status === "awaiting") payment += `, courier deposit ${rupees(o.deposit_amount)} due`;
  return {
    ref: o.order_ref,
    customer: [o.customer_name, o.customer_phone].filter(Boolean).join(", "),
    items,
    total: `${rupees(o.total)} (${Number(o.delivery_fee) ? `incl. ${rupees(o.delivery_fee)} delivery` : "free delivery"})`,
    payment,
    address: [o.shipping_address, o.city, o.district].filter(Boolean).join(", "),
    notes: o.notes || "",
  };
};

// WhatsApp template values may not contain line breaks, tabs or long runs of spaces.
const param = (s: string, max = 300) => {
  const t = s.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
  return (t.length > max ? `${t.slice(0, max - 1)}…` : t) || "-";
};

const sendMeta = async (to: string[], s: ReturnType<typeof summary>) => {
  const url = `https://graph.facebook.com/${env("WHATSAPP_GRAPH_VERSION") || "v23.0"}/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`;
  // Template body (see supabase/README.md): order {{1}}, customer {{2}}, items {{3}}, total {{4}},
  // payment {{5}}, deliver to {{6}}, notes {{7}}.
  const values = [s.ref, s.customer, s.items, s.total, s.payment, s.address, s.notes].map((v) => param(v));
  for (const number of to) {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("WHATSAPP_TOKEN")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: number,
        type: "template",
        template: {
          name: env("WHATSAPP_TEMPLATE") || "new_order_alert",
          language: { code: env("WHATSAPP_TEMPLATE_LANG") || "en" },
          components: [{ type: "body", parameters: values.map((text) => ({ type: "text", text })) }],
        },
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Meta ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
};

const sendCallMeBot = async (to: string, s: ReturnType<typeof summary>) => {
  const text = [
    `New order ${s.ref}`,
    `Customer: ${s.customer}`,
    `Items: ${s.items}`,
    `Total: ${s.total}`,
    `Payment: ${s.payment}`,
    `Deliver to: ${s.address}`,
    ...(s.notes ? [`Notes: ${s.notes}`] : []),
  ].join("\n");
  const url = `https://api.callmebot.com/whatsapp.php?${new URLSearchParams({ phone: `+${to}`, text, apikey: env("CALLMEBOT_APIKEY") })}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  const body = await res.text();
  if (!res.ok || /error|invalid/i.test(body)) throw new Error(`CallMeBot ${res.status}: ${body.replace(/<[^>]+>/g, " ").slice(0, 300)}`);
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const ref = typeof body?.order_ref === "string" ? body.order_ref.trim() : "";
    if (!REF.test(ref)) return json({ error: "Invalid order reference" }, 400);

    // ---- Which service sends the alert
    const to = env("WHATSAPP_ALERT_TO").split(",").map((n) => n.replace(/[^0-9]/g, "")).filter(Boolean);
    const hasMeta = !!(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID"));
    const hasCallMeBot = !!env("CALLMEBOT_APIKEY");
    const choice = env("WHATSAPP_PROVIDER").toLowerCase();
    const provider = choice === "meta" || choice === "callmebot" ? choice : hasMeta ? "meta" : hasCallMeBot ? "callmebot" : "";
    if (!to.length || !provider || (provider === "meta" && !hasMeta) || (provider === "callmebot" && !hasCallMeBot)) {
      console.log("order-notify: WhatsApp alerts are not configured");
      return json({ sent: false, reason: "not_configured" });
    }

    const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: order, error } = await admin
      .from("orders")
      .select(
        "id, order_ref, created_at, customer_name, customer_phone, customer_email, shipping_address, city, district, notes, items, subtotal, delivery_fee, total, payment_method, payment_status, deposit_amount, deposit_status, whatsapp_notified_at",
      )
      .eq("order_ref", ref)
      .maybeSingle<Order>();
    if (error) throw error;
    if (!order) return json({ sent: false, reason: "not_found" }, 404);
    if (order.whatsapp_notified_at) return json({ sent: false, reason: "already_sent" });

    const eligible =
      order.payment_method === "card"
        ? order.payment_status === "paid"
        : Date.now() - new Date(order.created_at).getTime() < FRESH_MS;
    if (!eligible) return json({ sent: false, reason: "not_eligible" });

    // ---- Claim the order, so two calls at once cannot both send
    const { data: claimed, error: cErr } = await admin
      .from("orders")
      .update({ whatsapp_notified_at: new Date().toISOString() })
      .eq("id", order.id)
      .is("whatsapp_notified_at", null)
      .select("id");
    if (cErr) throw cErr;
    if (!claimed?.length) return json({ sent: false, reason: "already_sent" });

    try {
      const s = summary(order);
      if (provider === "meta") await sendMeta(to, s);
      else await sendCallMeBot(to[0], s);
    } catch (e) {
      // Release the claim so a later call can try again.
      await admin.from("orders").update({ whatsapp_notified_at: null }).eq("id", order.id);
      throw e;
    }

    console.log(`order-notify: ${ref} sent via ${provider}`);
    return json({ sent: true });
  } catch (e) {
    console.error("order-notify error:", (e as Error)?.message ?? e);
    return json({ error: "Could not send the WhatsApp alert" }, 502);
  }
});
