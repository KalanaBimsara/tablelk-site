import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const GALLERY_CATEGORIES = [
  { id: "office", label: "Offices" },
  { id: "institute", label: "Institutes" },
  { id: "shop", label: "Shops" },
  { id: "home", label: "Homes" },
  { id: "other", label: "Other" },
] as const;

export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number]["id"];

export interface GalleryItem {
  id: string;
  image_url: string;
  caption: string;
  location: string | null;
  category: GalleryCategory;
  product_id: string | null;
  /** Table size from src/lib/gallerySizes.ts. Missing until the 2026-12-17 migration has run. */
  size?: string | null;
  sort_order: number;
  published: boolean;
  created_at: string;
}

const fetchGallery = async (all: boolean): Promise<GalleryItem[]> => {
  let q = (supabase as any)
    .from("gallery_items")
    .select("*")
    .order("sort_order")
    .order("created_at", { ascending: false });
  if (!all) q = q.eq("published", true);
  const { data, error } = await q;
  if (error) throw error;
  return (data || []) as GalleryItem[];
};

/** Published photos for the customer gallery page. */
export const useGalleryItems = () =>
  useQuery({ queryKey: ["gallery_items", "public"], queryFn: () => fetchGallery(false), staleTime: 60_000, retry: 1 });

/** Admin list: every photo, hidden ones included. */
export const useAllGalleryItems = () =>
  useQuery({ queryKey: ["gallery_items", "admin"], queryFn: () => fetchGallery(true) });
