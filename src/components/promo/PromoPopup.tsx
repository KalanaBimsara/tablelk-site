import React, { useEffect, useState } from "react";
import { ArrowRight, Copy } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { photo, showPlaceholder, SIZES } from "@/lib/photo";
import { copyCode, PromoLink, safeLink, usePromoSlot } from "./promo";

const DELAY_MS = 6000;

/**
 * The offer as a popup, a few seconds after a visitor arrives. It shows once per offer on this
 * device: closing it, or following its link, counts as seen.
 */
const PromoPopup: React.FC = () => {
  const { promo, close } = usePromoSlot("popup");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!promo) {
      setOpen(false);
      return;
    }
    const t = window.setTimeout(() => setOpen(true), DELAY_MS);
    return () => window.clearTimeout(t);
  }, [promo]);

  if (!promo) return null;

  const dismiss = () => {
    setOpen(false);
    close();
  };
  const hasLink = !!(promo.ctaLabel && safeLink(promo.ctaLink));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && dismiss()}>
      <DialogContent className="w-[calc(100%-2.5rem)] max-w-md gap-0 overflow-hidden rounded-2xl border-none bg-board p-0 sm:rounded-2xl [&>button]:right-3 [&>button]:top-3 [&>button]:flex [&>button]:h-10 [&>button]:w-10 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:bg-board/90 [&>button]:opacity-100">
        {promo.imageUrl ? (
          <img
            {...photo(promo.imageUrl, SIZES.half)}
            alt=""
            className="aspect-[16/10] w-full bg-ash object-cover"
            onError={showPlaceholder}
          />
        ) : (
          <div className="mat-teak h-3" aria-hidden="true" />
        )}

        <div className="p-6 md:p-8">
          {/* The dialog's own title sizes are utilities, so the heading size is set the same way. */}
          <DialogTitle className="text-balance pr-8 font-display text-[1.75rem] font-bold leading-[1.08] tracking-[-0.022em] md:text-[2rem]">
            {promo.headline}
          </DialogTitle>
          {promo.message ? (
            <DialogDescription className="mt-3 text-base text-steel">{promo.message}</DialogDescription>
          ) : (
            <DialogDescription className="sr-only">Current offer from Table LK</DialogDescription>
          )}

          {promo.code && (
            <button
              type="button"
              onClick={() => copyCode(promo.code)}
              className="group mt-6 flex w-full items-center justify-between gap-4 rounded-xl border border-dashed border-ink/40 px-4 py-3 text-left transition-colors duration-300 hover:border-ink"
            >
              <span>
                <span className="block text-sm text-steel">Your code</span>
                <span className="num font-display text-xl font-bold tracking-wide">{promo.code}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy
              </span>
            </button>
          )}

          <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
            {hasLink && (
              <PromoLink
                promo={promo}
                onClick={dismiss}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-teak px-6 font-semibold text-ink transition-transform duration-300 ease-out-expo active:scale-[0.97]"
              >
                {promo.ctaLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </PromoLink>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-full px-6 font-semibold text-steel transition-colors duration-300 hover:text-ink"
            >
              {hasLink ? "Not now" : "Close"}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PromoPopup;
