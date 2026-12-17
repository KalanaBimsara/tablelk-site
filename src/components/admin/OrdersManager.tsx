import React, { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { PaymentMethodBadge, PaymentStatusBadge } from "@/components/PaymentBadges";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FRAME_FINISHES, TOP_FINISHES } from "@/lib/finishes";
import { parseVariant } from "@/lib/variant";
import { cn } from "@/lib/utils";

interface Order {
  id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  shipping_address: string | null;
  total: number;
  status: string;
  items: any;
  notes?: string | null;
  created_at: string;
  // Newer columns; tolerate rows / databases without them.
  order_ref?: string | null;
  city?: string | null;
  district?: string | null;
  subtotal?: number | null;
  delivery_fee?: number | null;
  payment_method?: string | null;
  payment_status?: string | null;
  paid_at?: string | null;
  deposit_amount?: number | null;
  deposit_status?: string | null;
  deposit_received_at?: string | null;
}

const STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"];
const money = (n: number) => `Rs. ${Number(n).toLocaleString()}`;

/** The tabs. A paid card order counts as confirmed even if its status was never changed. */
const GROUPS = [
  { id: "pending", label: "Pending", hint: "Waiting for payment, the courier deposit or your confirmation." },
  { id: "confirmed", label: "Confirmed", hint: "Paid or confirmed: build and deliver these. Shipped orders stay here until delivered." },
  { id: "delivered", label: "Delivered", hint: "Delivered to the customer." },
  { id: "cancelled", label: "Cancelled", hint: "Cancelled orders." },
] as const;
type Group = (typeof GROUPS)[number]["id"];

const groupOf = (o: Order): Group => {
  if (o.status === "delivered") return "delivered";
  if (o.status === "cancelled") return "cancelled";
  if (o.status === "confirmed" || o.status === "shipped" || o.payment_status === "paid") return "confirmed";
  return "pending";
};

const norm = (v: string) => v.trim().toLowerCase();
const topMat = (name: string) => TOP_FINISHES.find((f) => norm(f.name) === norm(name) || f.id === norm(name))?.mat;
const legMat = (name: string) => FRAME_FINISHES.find((f) => norm(f.name).startsWith(norm(name)))?.mat;

/** One line of a finish, with a sample swatch so it reads at a glance. */
const FinishLine: React.FC<{ label: string; value?: string; mat?: string }> = ({ label, value, mat }) => (
  <div className="flex items-center gap-1.5">
    <span
      className={cn("h-3.5 w-3.5 shrink-0 rounded-full border border-black/20", mat ?? "bg-transparent border-dashed")}
      aria-hidden="true"
    />
    <span className="text-muted-foreground">{label}:</span>
    {value ? <span className="font-semibold">{value}</span> : <span className="italic text-amber-700">not given, ask the customer</span>}
  </div>
);

const OrderItem: React.FC<{ it: any }> = ({ it }) => {
  // Orders store the top in color and the legs in legs; older ones may hold "Teak top, Black legs" in color.
  const parsed = parseVariant(it.color);
  const top = parsed.top;
  const legs = it.legs || parsed.legs;
  return (
    <div className="rounded-md border bg-muted/30 p-2">
      <div className="font-medium">
        {it.name || it.product_name || it.product_id || "Item"} <span className="text-muted-foreground">× {it.quantity || 1}</span>
      </div>
      <div className="mt-1 space-y-0.5">
        <FinishLine label="Top" value={top} mat={top ? topMat(top) : undefined} />
        <FinishLine label="Legs" value={legs} mat={legs ? legMat(legs) : undefined} />
      </div>
    </div>
  );
};

const OrdersManager: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    else setOrders(data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const [tab, setTab] = useState<Group>("pending");

  const updateStatus = async (id: string, status: string) => {
    const { error } = await (supabase as any).from("orders").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    const moved = GROUPS.find((g) => g.id === groupOf({ ...orders.find((o) => o.id === id)!, status }));
    toast.success(moved && moved.id !== tab ? `Status updated. The order is now under ${moved.label}.` : "Status updated");
    load();
  };

  // Courier fee deposit received: confirm the order too if it was still pending.
  const markDeposit = async (o: Order) => {
    const patch: Record<string, unknown> = { deposit_status: "received", deposit_received_at: new Date().toISOString() };
    if (o.status === "pending") patch.status = "confirmed";
    const { error } = await (supabase as any).from("orders").update(patch).eq("id", o.id);
    if (error) return toast.error(error.message);
    toast.success(o.status === "pending" ? "Deposit received, order confirmed" : "Deposit marked as received");
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this order?")) return;
    const { error } = await (supabase as any).from("orders").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Deleted");
    load();
  };

  const counts = GROUPS.reduce(
    (acc, g) => ({ ...acc, [g.id]: orders.filter((o) => groupOf(o) === g.id).length }),
    {} as Record<Group, number>,
  );

  const renderTable = (group: Group) => {
    const list = orders.filter((o) => groupOf(o) === group);
    return (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((o) => {
                  const address = [o.shipping_address, o.city, o.district].filter(Boolean).join(", ");
                  const items: any[] = Array.isArray(o.items) ? o.items : [];
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="text-sm align-top">
                        <div className="font-mono font-medium whitespace-nowrap">{o.order_ref || `#${o.id.slice(0, 8)}`}</div>
                        <div className="text-xs text-muted-foreground whitespace-nowrap">{new Date(o.created_at).toLocaleString()}</div>
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="font-medium">{o.customer_name}</div>
                        <div className="text-xs text-muted-foreground max-w-[220px]">{address}</div>
                        {o.notes && <div className="text-xs text-muted-foreground italic max-w-[220px] mt-1">{o.notes}</div>}
                      </TableCell>
                      <TableCell className="text-sm align-top">
                        <div>{o.customer_email}</div>
                        <div>{o.customer_phone}</div>
                      </TableCell>
                      <TableCell className="text-xs align-top min-w-[220px]">
                        <div className="space-y-1.5">
                          {items.map((it, i) => (
                            <OrderItem key={i} it={it} />
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="align-top whitespace-nowrap">
                        <div className="font-medium">{money(o.total)}</div>
                        {o.subtotal != null && o.delivery_fee != null && (
                          <div className="text-xs text-muted-foreground">
                            {money(o.subtotal)} + {Number(o.delivery_fee) === 0 ? "free delivery" : `${money(o.delivery_fee)} ${o.deposit_status && o.deposit_status !== "not_required" ? "courier" : "delivery"}`}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="align-top">
                        <div className="flex flex-col items-start gap-1">
                          <PaymentMethodBadge method={o.payment_method} />
                          <PaymentStatusBadge status={o.payment_status} />
                          {o.paid_at && (
                            <span className="text-xs text-muted-foreground whitespace-nowrap">
                              {new Date(o.paid_at).toLocaleString()}
                            </span>
                          )}
                          {o.deposit_status === "awaiting" && (
                            <div className="mt-1 space-y-1.5 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs">
                              <div className="font-medium whitespace-nowrap">Courier deposit due: {money(o.deposit_amount || 0)}</div>
                              <Button size="sm" variant="outline" className="h-8 bg-white" onClick={() => markDeposit(o)}>
                                Mark deposit received
                              </Button>
                            </div>
                          )}
                          {o.deposit_status === "received" && (
                            <span className="text-xs text-muted-foreground whitespace-nowrap">
                              Courier deposit {money(o.deposit_amount || 0)} received
                              {o.deposit_received_at ? ` ${new Date(o.deposit_received_at).toLocaleDateString()}` : ""}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="align-top">
                        <Select value={o.status} onValueChange={(v) => updateStatus(o.id, v)}>
                          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="align-top">
                        <Button size="sm" variant="destructive" onClick={() => remove(o.id)} aria-label="Delete order">
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {list.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                      No {GROUPS.find((g) => g.id === group)!.label.toLowerCase()} orders.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Orders ({orders.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : (
          <Tabs value={tab} onValueChange={(v) => setTab(v as Group)}>
            <TabsList className="mb-2 flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl p-1 sm:inline-flex sm:w-auto [&>button]:min-h-[2.75rem] [&>button]:shrink-0 [&>button]:gap-2 [&>button]:rounded-lg [&>button]:px-4 sm:[&>button]:min-h-[2.25rem]">
              {GROUPS.map((g) => (
                <TabsTrigger key={g.id} value={g.id}>
                  {g.label}
                  <span className="rounded-full bg-black/[0.07] px-2 py-0.5 text-xs tabular-nums">{counts[g.id]}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            {GROUPS.map((g) => (
              <TabsContent key={g.id} value={g.id} className="mt-0">
                <p className="mb-3 text-sm text-muted-foreground">{g.hint}</p>
                {renderTable(g.id)}
              </TabsContent>
            ))}
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
};

export default OrdersManager;
