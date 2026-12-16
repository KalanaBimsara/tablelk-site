import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { policyConfig, WESTERN_DISTRICTS } from "@/lib/policyConfig";

/**
 * Settings the admin edits (Admin → Delivery and Admin → Promotions), stored as JSON in
 * site_content under the keys "delivery" and "promo". The order trigger in the database reads
 * the same "delivery" row, so the fee shown here is the fee the order is saved with.
 */

export interface DeliverySettings {
  /** Colombo, Gampaha and Kalutara. */
  westernFee: number;
  /** Every other district. Deposited by bank transfer before a cash-on-delivery order is confirmed. */
  courierFee: number;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
}

export type PromoPlacement = "banner" | "popup" | "both";

export interface Promo {
  enabled: boolean;
  placement: PromoPlacement;
  headline: string;
  message: string;
  code: string;
  ctaLabel: string;
  ctaLink: string;
  imageUrl: string;
  /** YYYY-MM-DD, first day shown (optional). */
  startsAt: string;
  /** YYYY-MM-DD, last day shown (optional). */
  endsAt: string;
}

type Raw = Record<string, any> | undefined;

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const fee = (v: unknown, fallback: number) => {
  const n = Number(v);
  return v !== "" && v !== null && v !== undefined && Number.isFinite(n) && n >= 0 ? n : fallback;
};

export const parseDelivery = (v: Raw): DeliverySettings => ({
  westernFee: fee(v?.western_fee, policyConfig.deliveryFee.western),
  courierFee: fee(v?.courier_fee, policyConfig.deliveryFee.other),
  bankName: str(v?.bank_name, 100),
  accountName: str(v?.account_name, 100),
  accountNumber: str(v?.account_number, 50),
  branch: str(v?.branch, 100),
});

export const parsePromo = (v: Raw): Promo => ({
  enabled: v?.enabled === true,
  placement: v?.placement === "popup" || v?.placement === "both" ? v.placement : "banner",
  headline: str(v?.headline, 120),
  message: str(v?.message, 400),
  code: str(v?.code, 40),
  ctaLabel: str(v?.cta_label, 40),
  ctaLink: str(v?.cta_link, 300),
  imageUrl: str(v?.image_url, 500),
  startsAt: str(v?.starts_at, 10),
  endsAt: str(v?.ends_at, 10),
});

/** True while the promotion is switched on, has a headline and today falls inside its dates. */
export const promoIsLive = (p: Promo, now = new Date()) => {
  if (!p.enabled || !p.headline) return false;
  const day = (d: string, end: boolean) => new Date(`${d}T${end ? "23:59:59" : "00:00:00"}`).getTime();
  if (p.startsAt && now.getTime() < day(p.startsAt, false)) return false;
  if (p.endsAt && now.getTime() > day(p.endsAt, true)) return false;
  return true;
};

/** Changes whenever the offer changes, so a visitor who closed the last one sees the new one. */
export const promoId = (p: Promo) => {
  const text = [p.headline, p.message, p.code, p.startsAt, p.endsAt].join("|");
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

export const isWesternProvince = (district?: string) =>
  !!district && (WESTERN_DISTRICTS as readonly string[]).includes(district);

// The last settings seen, so a returning visitor's promotion banner is in place on first paint.
const CACHE_KEY = "tlk-site-settings";
const readCache = (): Record<string, Raw> | undefined => {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    return v && typeof v === "object" ? v : undefined;
  } catch {
    return undefined;
  }
};

const fetchSettings = async (): Promise<Record<string, Raw>> => {
  const { data, error } = await (supabase as any).from("site_content").select("key, value").in("key", ["delivery", "promo"]);
  if (error) throw error;
  const out: Record<string, Raw> = {};
  (data || []).forEach((r: { key: string; value: Raw }) => (out[r.key] = r.value));
  // Development only: try settings without saving them (localStorage "tlk-dev-settings",
  // e.g. {"promo": {...}, "delivery": {...}}). Never part of a production build.
  if (import.meta.env.DEV) {
    try {
      Object.assign(out, JSON.parse(localStorage.getItem("tlk-dev-settings") || "{}"));
    } catch {
      /* not JSON */
    }
  }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(out));
  } catch {
    /* storage full or blocked */
  }
  return out;
};

export const useSiteSettings = () =>
  useQuery({
    queryKey: ["site_settings"],
    queryFn: fetchSettings,
    initialData: readCache,
    initialDataUpdatedAt: 0, // always check for newer settings
    staleTime: 60_000,
    retry: 1,
  });

export const useDeliverySettings = () => {
  const q = useSiteSettings();
  const settings = parseDelivery(q.data?.delivery);
  const feeFor = (district?: string) => (isWesternProvince(district) ? settings.westernFee : settings.courierFee);
  /** The courier fee a cash-on-delivery or WhatsApp order must deposit first (0 when none). */
  const depositFor = (district?: string) => (district && !isWesternProvince(district) ? settings.courierFee : 0);
  const hasBankDetails = !!(settings.accountNumber && settings.bankName);
  return { ...settings, feeFor, depositFor, hasBankDetails, isLoading: q.isLoading };
};

export const usePromo = () => {
  const q = useSiteSettings();
  return parsePromo(q.data?.promo);
};
