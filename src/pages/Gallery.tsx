import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, Facebook } from "lucide-react";
import Layout from "@/components/Layout";
import SEOHead from "@/components/SEOHead";
import ReviewCard, { Stars } from "@/components/ReviewCard";
import { Reveal, RevealGroup, RevealItem, SplitText } from "@/components/motion";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { GALLERY_CATEGORIES, GalleryCategory, useGalleryItems } from "@/hooks/useGallery";
import { usePublishedReviews } from "@/hooks/useCustomerReviews";
import { useProducts } from "@/hooks/useProducts";
import { photo, photoDims, showPlaceholder, SIZES } from "@/lib/photo";
import { PHOTOS } from "@/lib/photos";
import { policyConfig } from "@/lib/policyConfig";
import { breadcrumbLd, routeSeo } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Shot = {
  id: string;
  src: string;
  caption: string;
  location?: string | null;
  category?: GalleryCategory;
  productId?: string | null;
};

/** Shown until the admin adds gallery photos: real Table LK tables from src/lib/photos.ts. */
const STARTER: Shot[] = [
  { id: "workshop", src: PHOTOS.workshop, caption: "L-shaped office table, ash-white top on a black frame" },
  { id: "lShaped", src: PHOTOS.lShaped, caption: "L-shaped workstation, teak top on a white frame" },
  { id: "dining", src: PHOTOS.dining, caption: "Teak-finish dining table on a black steel frame" },
  { id: "computer", src: PHOTOS.computer, caption: "Computer table, black top on a white frame" },
];

const quietButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-full border border-ink/25 px-6 font-semibold transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-white";

// ---------------------------------------------------------------------------

const Lightbox: React.FC<{
  shots: Shot[];
  index: number | null;
  onIndex: (i: number | null) => void;
  productName: (id?: string | null) => string | undefined;
}> = ({ shots, index, onIndex, productName }) => {
  const shot = index === null ? null : shots[index];
  const many = shots.length > 1;
  const step = useCallback(
    (d: number) => index !== null && onIndex((index + d + shots.length) % shots.length),
    [index, onIndex, shots.length],
  );

  useEffect(() => {
    if (index === null || !many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, many, step]);

  const arrow =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-ink transition-transform duration-300 ease-out-expo hover:scale-105 active:scale-95";
  const name = productName(shot?.productId);

  return (
    <Dialog open={!!shot} onOpenChange={(o) => !o && onIndex(null)}>
      <DialogContent
        data-lenis-prevent=""
        className="max-w-5xl gap-0 overflow-hidden rounded-2xl border-none bg-ink p-2 text-white sm:rounded-2xl [&>button]:right-4 [&>button]:top-4 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:bg-white [&>button]:text-ink [&>button]:opacity-100"
      >
        {shot && (
          <>
            <img
              key={shot.src}
              {...photo(shot.src, SIZES.lightbox)}
              alt={shot.caption || "A table made by Table LK"}
              className="max-h-[74vh] w-full rounded-xl bg-white/5 object-contain"
              onError={showPlaceholder}
            />
            <div className="flex items-center gap-4 px-3 pb-2 pt-4 md:px-4">
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-base font-semibold leading-snug text-white md:text-lg">
                  {shot.caption || "A table made by Table LK"}
                </DialogTitle>
                <DialogDescription className="num mt-1 text-sm text-white/65">
                  {[shot.location, many ? `${index! + 1} of ${shots.length}` : ""].filter(Boolean).join(" · ")}
                  {name && shot.productId && (
                    <>
                      {" · "}
                      <Link
                        to={`/product/${shot.productId}`}
                        className="font-medium text-white underline underline-offset-4 hover:text-teak-tint"
                      >
                        {name}
                      </Link>
                    </>
                  )}
                </DialogDescription>
              </div>
              {many && (
                <div className="flex gap-2">
                  <button type="button" className={arrow} onClick={() => step(-1)} aria-label="Previous photo">
                    <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button type="button" className={arrow} onClick={() => step(1)} aria-label="Next photo">
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

// ---------------------------------------------------------------------------

/**
 * Facebook's page plugin, loaded only when the visitor asks for it: until then the page
 * sends nothing to Facebook and sets no Facebook cookies.
 */
const FacebookPage: React.FC = () => {
  const [show, setShow] = useState(false);
  const src = `https://www.facebook.com/plugins/page.php?${new URLSearchParams({
    href: policyConfig.facebookUrl,
    tabs: "timeline",
    width: "500",
    height: "640",
    small_header: "true",
    adapt_container_width: "true",
    hide_cover: "false",
    show_facepile: "false",
  })}`;

  return (
    <section id="facebook" aria-labelledby="facebook-title" className="section scroll-mt-header border-t border-ink/10">
      <div className="shell grid gap-10 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <h2 id="facebook-title" className="display-lg max-w-[12ch]">
            More on our Facebook page
          </h2>
          <p className="mt-5 max-w-[46ch] text-steel md:text-lg">
            Customers tag us in photos of their new tables and leave reviews on Facebook. Our latest posts are there
            too, with new finishes and offers.
          </p>
          <a href={policyConfig.facebookUrl} target="_blank" rel="noopener noreferrer" className={cn(quietButton, "mt-8")}>
            <Facebook className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
            Open Facebook
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        <div className="lg:col-span-7">
          <div className="mx-auto w-full max-w-[500px] overflow-hidden rounded-2xl border border-ink/10 bg-board">
            {show ? (
              <iframe
                title="Table LK on Facebook"
                src={src}
                width="500"
                height="640"
                className="block h-[640px] w-full border-0"
                loading="lazy"
                allow="encrypted-media"
              />
            ) : (
              <div className="flex h-[22rem] flex-col items-center justify-center gap-5 px-6 text-center md:h-[26rem]">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-navy text-white">
                  <Facebook className="h-6 w-6" aria-hidden="true" />
                </span>
                <p className="max-w-[34ch] text-steel">
                  Show our Facebook posts here. Facebook may set cookies once the posts load.
                </p>
                <button
                  type="button"
                  onClick={() => setShow(true)}
                  className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-6 font-semibold text-white transition-transform duration-300 ease-out-expo active:scale-[0.97]"
                >
                  Show Facebook posts
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

// ---------------------------------------------------------------------------

const Gallery: React.FC = () => {
  const { data: items = [], isLoading } = useGalleryItems();
  const { data: reviews = [] } = usePublishedReviews();
  const { data: products = [] } = useProducts();
  const [filter, setFilter] = useState<GalleryCategory | "all">("all");
  const [open, setOpen] = useState<number | null>(null);

  const productName = useCallback(
    (id?: string | null) => (id ? products.find((p) => String(p.id) === id)?.name : undefined),
    [products],
  );

  const allShots: Shot[] = useMemo(
    () =>
      items.length
        ? items.map((g) => ({
            id: g.id,
            src: g.image_url,
            caption: g.caption,
            location: g.location,
            category: g.category,
            productId: g.product_id,
          }))
        : isLoading
          ? []
          : STARTER,
    [items, isLoading],
  );

  const categories = GALLERY_CATEGORIES.filter((c) => allShots.some((s) => s.category === c.id));
  const shots = filter === "all" ? allShots : allShots.filter((s) => s.category === filter);
  const average = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : 0;

  const pill = (active: boolean) =>
    cn(
      "inline-flex h-11 shrink-0 items-center rounded-full border px-5 text-[0.9375rem] font-semibold transition-colors duration-300",
      active ? "border-ink bg-ink text-white" : "border-ink/20 hover:border-ink",
    );

  return (
    <Layout>
      <SEOHead
        {...routeSeo("/gallery")}
        ogImage={allShots[0]?.src}
        jsonLd={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Customer gallery", path: "/gallery" },
        ])}
      />

      <header className="shell pb-8 pt-8 md:pb-12 md:pt-14">
        <SplitText as="h1" immediate text="Customer gallery" className="display-lg" />
        <div className="mt-4 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <p className="max-w-[54ch] text-steel md:text-lg">
            Tables we built in our Bandaragama workshop and delivered to offices, institutes and homes across Sri
            Lanka, and what the people who use them say.
          </p>
          <nav aria-label="On this page" className="flex shrink-0 gap-x-6 font-semibold">
            <a href="#reviews" className="link-draw">
              Reviews
            </a>
            <a href="#facebook" className="link-draw">
              Facebook
            </a>
          </nav>
        </div>
      </header>

      <section aria-label="Photos of delivered tables" className="shell">
        {categories.length > 1 && (
          <div
            role="group"
            aria-label="Show photos from"
            className="-mx-5 mb-6 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:mb-8 md:px-0"
          >
            <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={pill(filter === "all")}>
              All
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={filter === c.id}
                onClick={() => setFilter(c.id)}
                className={pill(filter === c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <div className="columns-2 gap-3 md:columns-3 md:gap-5 lg:columns-4" aria-hidden="true">
            {[0.8, 1.25, 1, 1.3, 0.75, 1.1, 0.9, 1.2].map((r, i) => (
              <div key={i} className="mb-3 animate-pulse rounded-xl bg-ink/[0.06] md:mb-5" style={{ aspectRatio: `1 / ${r}` }} />
            ))}
          </div>
        ) : (
          <RevealGroup
            key={filter}
            stagger={0.05}
            className={cn(
              "columns-2 gap-3 md:gap-5",
              // A short wall reads better as two large columns than as a half-empty row.
              shots.length > 4 && "md:columns-3 lg:columns-4",
            )}
          >
            {shots.map((s, i) => (
              <RevealItem key={s.id} className="mb-5 break-inside-avoid md:mb-7">
                <figure>
                  <button
                    type="button"
                    onClick={() => setOpen(i)}
                    className="group/shot block w-full overflow-hidden rounded-xl bg-ink/[0.06] transition-transform duration-300 ease-out-expo active:scale-[0.98]"
                    aria-label={`Open photo: ${s.caption || "a table made by Table LK"}`}
                  >
                    <img
                      {...photo(s.src, SIZES.gallery)}
                      {...photoDims(s.src)}
                      alt={s.caption || "A table made by Table LK"}
                      className="h-auto w-full transition-transform duration-700 ease-out-expo group-hover/shot:scale-[1.04]"
                      loading={i < 4 ? "eager" : "lazy"}
                      decoding="async"
                      onError={showPlaceholder}
                    />
                  </button>
                  {(s.caption || s.location) && (
                    <figcaption className="mt-2.5 text-sm leading-snug md:text-[0.9375rem]">
                      {s.caption && <span className="block font-semibold">{s.caption}</span>}
                      {s.location && <span className="mt-0.5 block text-steel">{s.location}</span>}
                    </figcaption>
                  )}
                </figure>
              </RevealItem>
            ))}
          </RevealGroup>
        )}
      </section>

      <section id="reviews" aria-labelledby="reviews-title" className="section scroll-mt-header mt-12 border-t border-ink/10 md:mt-16">
        <div className="shell">
          <div className="mb-10 flex flex-col gap-6 md:mb-14 md:flex-row md:items-end md:justify-between">
            <div>
              <h2 id="reviews-title" className="display-lg">
                What customers say
              </h2>
              <Reveal delay={0.1} className="mt-5">
                {reviews.length > 0 ? (
                  <div className="flex items-center gap-3 text-steel">
                    <Stars rating={Math.round(average)} />
                    <span className="num">
                      {average.toFixed(1)} from {reviews.length} review{reviews.length > 1 ? "s" : ""}
                    </span>
                  </div>
                ) : (
                  <p className="max-w-[48ch] text-steel md:text-lg">
                    Our customers' reviews are on our Facebook page. Ordered from us? Tell us how your table is doing on
                    WhatsApp or Facebook.
                  </p>
                )}
              </Reveal>
            </div>
            <Link to="/shop" className="group inline-flex shrink-0 items-center gap-2 font-semibold">
              <span className="link-draw">Shop tables</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-out-expo group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>

          {reviews.length > 0 && (
            <RevealGroup className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
              {reviews.map((r) => (
                <RevealItem key={r.id}>
                  <ReviewCard review={r} productName={productName(r.product_id)} />
                </RevealItem>
              ))}
            </RevealGroup>
          )}
        </div>
      </section>

      <FacebookPage />

      <Lightbox shots={shots} index={open} onIndex={setOpen} productName={productName} />
    </Layout>
  );
};

export default Gallery;
