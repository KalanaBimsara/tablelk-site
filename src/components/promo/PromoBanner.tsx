import React, { useLayoutEffect } from "react";
import { ArrowRight, X } from "lucide-react";
import { copyCode, PromoLink, usePromoSlot } from "./promo";

/**
 * The offer strip at the top of the fixed header. While it shows, the root element carries
 * data-promo-banner, which adds its height to --header-h (index.css), so Layout's page offset,
 * sticky panels and anchor targets all move down with it.
 */
const PromoBanner: React.FC = () => {
  const { promo, close } = usePromoSlot("banner");

  useLayoutEffect(() => {
    if (!promo) return;
    const root = document.documentElement;
    root.setAttribute("data-promo-banner", "");
    return () => root.removeAttribute("data-promo-banner");
  }, [promo]);

  if (!promo) return null;

  return (
    <div
      role="region"
      aria-label="Current offer"
      className="mat-teak relative flex h-[var(--promo-h)] items-center text-ink"
    >
      <div className="shell flex min-w-0 items-center justify-center gap-x-4 pr-14 text-sm md:text-[0.9375rem]">
        <p className="min-w-0 truncate">
          <span className="font-semibold">{promo.headline}</span>
          {promo.message && <span className="hidden text-ink/80 lg:inline"> {promo.message}</span>}
        </p>
        {promo.code && (
          <button
            type="button"
            onClick={() => copyCode(promo.code)}
            className="num hidden shrink-0 rounded-md border border-dashed border-ink/50 px-2 py-0.5 font-semibold tracking-wide transition-colors duration-300 hover:bg-ink hover:text-white sm:inline-block"
            aria-label={`Copy code ${promo.code}`}
          >
            {promo.code}
          </button>
        )}
        {promo.ctaLabel && (
          <PromoLink promo={promo} className="group inline-flex shrink-0 items-center gap-1 font-semibold underline-offset-4 hover:underline">
            {promo.ctaLabel}
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 ease-out-expo group-hover:translate-x-0.5" aria-hidden="true" />
          </PromoLink>
        )}
      </div>
      <button
        type="button"
        onClick={close}
        className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full transition-colors duration-300 hover:bg-ink/10 md:right-3"
        aria-label="Close offer"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
};

export default PromoBanner;
