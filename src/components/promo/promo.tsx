import React, { useCallback, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { promoId, promoIsLive, usePromo, type Promo } from "@/hooks/useSiteSettings";

/** Pages where an offer would only get in the way of a task. */
const QUIET_PATHS = /^\/(checkout|payment|admin|login|register|forgot-password|reset-password)(\/|$)/;

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the offer just shows again next time */
  }
};

/**
 * The live promotion for this page, or null. `slot` is where it would show: the banner in the
 * header or the popup. Closing either is remembered on this device until the offer changes.
 */
export const usePromoSlot = (slot: "banner" | "popup") => {
  const promo = usePromo();
  const { pathname } = useLocation();
  const id = promoId(promo);
  const key = `tlk-promo-${slot}-closed`;
  const [closedId, setClosedId] = useState(() => read(key));

  const wanted = promo.placement === "both" || promo.placement === slot;
  const live = wanted && promoIsLive(promo) && !QUIET_PATHS.test(pathname) && closedId !== id;

  const close = useCallback(() => {
    write(key, id);
    setClosedId(id);
  }, [key, id]);

  return { promo: live ? promo : null, close };
};

/** Only same-site paths and https links are followed. */
export const safeLink = (href: string) => (href.startsWith("/") && !href.startsWith("//") ? href : /^https:\/\//i.test(href) ? href : "");

export const PromoLink: React.FC<{
  promo: Promo;
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
}> = ({ promo, className, onClick, children }) => {
  const href = safeLink(promo.ctaLink);
  if (!href) return null;
  return href.startsWith("/") ? (
    <Link to={href} className={className} onClick={onClick}>
      {children}
    </Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} onClick={onClick}>
      {children}
    </a>
  );
};

export const copyCode = async (code: string) => {
  try {
    await navigator.clipboard.writeText(code);
    toast.success(`Code ${code} copied`);
  } catch {
    toast(`Your code: ${code}`);
  }
};
