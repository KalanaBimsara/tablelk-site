/**
 * A cart line's finish: the top colour (one of the product's colours) and the leg colour.
 * The cart keeps both in one label, "Teak top, Black legs", so lines with different legs stay apart;
 * orders store them as two fields, `color` (the top) and `legs`.
 */

/** Powder-coat colours every steel frame is made in. */
export const LEG_COLOURS = ["Black", "White"] as const;
export type LegColour = (typeof LEG_COLOURS)[number];
export const DEFAULT_LEGS: LegColour = "Black";

export const isLegColour = (value: unknown): value is LegColour => LEG_COLOURS.includes(value as LegColour);

export const variantLabel = (top?: string, legs?: string) =>
  [top && `${top} top`, legs && `${legs} legs`].filter(Boolean).join(", ");

const LABEL = /^(?:(.+?) top)?(?:,\s*)?(?:(Black|White) legs)?$/;

/** Splits a cart label back into its parts. A plain colour (older carts and orders) is the top. */
export const parseVariant = (label?: string | null): { top?: string; legs?: LegColour } => {
  const text = (label ?? "").trim();
  if (!text) return {};
  const match = LABEL.exec(text);
  if (match && (match[1] || match[2])) return { top: match[1], legs: match[2] as LegColour | undefined };
  return { top: text };
};
