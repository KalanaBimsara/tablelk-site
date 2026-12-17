/**
 * Table sizes a gallery photo can be tagged with (Admin → Gallery), grouped for the dropdown.
 * The labels are stored as they are, so renaming one leaves old photos on the old label.
 */
export const GALLERY_SIZE_GROUPS: { label: string; sizes: string[] }[] = [
  {
    label: "Tables, width × length",
    sizes: [
      '24" x 32"',
      '24" x 36"',
      '24" x 48"',
      '24" x 60"',
      '24" x 72"',
      '24" x 84"',
      '24" x 96"',
      '30" x 48"',
      '36" x 48"',
      '48" x 48"',
      '30" x 60"',
      '36" x 60"',
      '48" x 60"',
      '30" x 72"',
      '36" x 72"',
      '48" x 72"',
      '30" x 84"',
      '36" x 84"',
      '48" x 84"',
      '30" x 96"',
      '36" x 96"',
      '48" x 96"',
    ],
  },
  { label: "Dining tables", sizes: ["Din 3ft x 3ft", "Din 4ft x 2.5ft", "Din 5ft x 3ft"] },
  {
    label: "Other sizes",
    sizes: ["Size A", "Size B", "Size C", "Size D", "Size E", "Size F", "Size G", "Size H"],
  },
];

export const GALLERY_SIZES = GALLERY_SIZE_GROUPS.flatMap((g) => g.sizes);

/** Sorts sizes into the dropdown's order; sizes no longer in the list go last. */
export const bySizeOrder = (a: string, b: string) => {
  const rank = (s: string) => {
    const i = GALLERY_SIZES.indexOf(s);
    return i === -1 ? GALLERY_SIZES.length : i;
  };
  return rank(a) - rank(b) || a.localeCompare(b);
};
