import React, { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ExternalLink, ImagePlus, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GALLERY_CATEGORIES, GalleryCategory, GalleryItem, useAllGalleryItems } from "@/hooks/useGallery";
import { GALLERY_SIZE_GROUPS } from "@/lib/gallerySizes";
import { deleteUploadedImage, uploadImage } from "@/lib/uploadImage";

const NO_SIZE = "none";
const MAX_FILES = 20;
const db = () => (supabase as any).from("gallery_items");
const categoryLabel = (c: string) => GALLERY_CATEGORIES.find((x) => x.id === c)?.label ?? c;

type Draft = {
  id: string;
  image_url: string;
  caption: string;
  location: string;
  category: GalleryCategory;
  size: string;
  published: boolean;
};

/** The size dropdown, grouped. The current value stays selectable even if it has left the list. */
const SizeSelect: React.FC<{ id?: string; value: string; onChange: (v: string) => void; className?: string }> = ({ id, value, onChange, className }) => {
  const known = GALLERY_SIZE_GROUPS.some((g) => g.sizes.includes(value));
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        <SelectItem value={NO_SIZE}>No size</SelectItem>
        {!known && value !== NO_SIZE && <SelectItem value={value}>{value}</SelectItem>}
        {GALLERY_SIZE_GROUPS.map((g) => (
          <SelectGroup key={g.label}>
            <SelectLabel>{g.label}</SelectLabel>
            {g.sizes.map((s) => (
              <SelectItem key={s} value={s}>{s}</SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
};

const MISSING_COLUMN = /size/i;
const sizeError = (message: string) =>
  MISSING_COLUMN.test(message) && /column|schema/i.test(message)
    ? "Sizes need the latest database update. Run supabase/migrations/20261217090000_gallery_sizes_and_leg_colour.sql in the Supabase SQL Editor, then try again."
    : message;

const GalleryManager: React.FC = () => {
  const qc = useQueryClient();
  const { data: items = [], isLoading, error } = useAllGalleryItems();
  const [uploadCategory, setUploadCategory] = useState<GalleryCategory>("office");
  const [uploadSize, setUploadSize] = useState(NO_SIZE);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ["gallery_items"] });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, MAX_FILES);
    if (files.length > MAX_FILES) toast.message(`Only the first ${MAX_FILES} photos were added. Add the rest in another batch.`);
    // New photos go first, in the order chosen.
    const first = items.length ? Math.min(...items.map((i) => i.sort_order)) : 0;
    setUploading({ done: 0, total: list.length });
    let added = 0;
    for (const [n, file] of list.entries()) {
      try {
        const url = await uploadImage(file, "gallery", 1800);
        const { error: e } = await db().insert({
          image_url: url,
          caption: "",
          category: uploadCategory,
          ...(uploadSize === NO_SIZE ? {} : { size: uploadSize }),
          sort_order: first - list.length + n,
          published: true,
        });
        if (e) {
          deleteUploadedImage(url).catch(() => undefined);
          throw new Error(sizeError(e.message));
        }
        added++;
      } catch (e: any) {
        toast.error(`${file.name}: ${e.message || "upload failed"}`);
      }
      setUploading({ done: n + 1, total: list.length });
    }
    setUploading(null);
    if (fileRef.current) fileRef.current.value = "";
    if (added) toast.success(`${added} photo${added > 1 ? "s" : ""} added. Add a caption so visitors know what they're looking at.`);
    refresh();
  };

  const openEdit = (g: GalleryItem) =>
    setDraft({
      id: g.id,
      image_url: g.image_url,
      caption: g.caption,
      location: g.location ?? "",
      category: g.category,
      size: g.size ?? NO_SIZE,
      published: g.published,
    });

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const { error: e } = await db()
      .update({
        caption: draft.caption.trim(),
        location: draft.location.trim() || null,
        category: draft.category,
        size: draft.size === NO_SIZE ? null : draft.size,
        published: draft.published,
      })
      .eq("id", draft.id);
    setSaving(false);
    if (e) return toast.error(sizeError(e.message));
    setDraft(null);
    toast.success("Photo updated");
    refresh();
  };

  const toggle = async (g: GalleryItem, published: boolean) => {
    const { error: e } = await db().update({ published }).eq("id", g.id);
    if (e) return toast.error(e.message);
    refresh();
  };

  // Swap places with the neighbour, then renumber everything so the order is always clean.
  const move = async (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= items.length) return;
    const order = [...items];
    [order[index], order[j]] = [order[j], order[index]];
    const results = await Promise.all(order.map((g, n) => (g.sort_order === n ? null : db().update({ sort_order: n }).eq("id", g.id))));
    const failed = results.find((r) => r?.error);
    if (failed) toast.error(failed.error.message);
    refresh();
  };

  const remove = async (g: GalleryItem) => {
    if (!window.confirm("Delete this photo from the gallery? This cannot be undone.")) return;
    const { error: e } = await db().delete().eq("id", g.id);
    if (e) return toast.error(e.message);
    deleteUploadedImage(g.image_url).catch(() => undefined);
    toast.success("Photo deleted");
    refresh();
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Customer gallery</CardTitle>
          <CardDescription className="mt-1.5 max-w-[60ch]">
            Photos of tables you have delivered, shown on the{" "}
            <a href="/gallery" target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
              Customer gallery <ExternalLink className="inline h-3 w-3" aria-hidden="true" />
            </a>{" "}
            page. Customer reviews for that page are managed in the Reviews tab. Only use photos the customer agreed to share.
          </CardDescription>
        </div>
        <div className="flex shrink-0 flex-wrap items-end gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="gl-upload-cat" className="text-xs">New photos are</Label>
            <Select value={uploadCategory} onValueChange={(v) => setUploadCategory(v as GalleryCategory)}>
              <SelectTrigger id="gl-upload-cat" className="h-10 w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GALLERY_CATEGORIES.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gl-upload-size" className="text-xs">Size</Label>
            <SizeSelect id="gl-upload-size" value={uploadSize} onChange={setUploadSize} className="h-10 w-40" />
          </div>
          <Button onClick={() => fileRef.current?.click()} disabled={!!uploading}>
            {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
            {uploading ? `Uploading ${uploading.done + 1} of ${uploading.total}` : "Add photos"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">
            Couldn't load the gallery: {(error as Error).message}. If the table is missing, run the latest migration
            (supabase/migrations/20261214120000_gallery_promotions_courier_whatsapp.sql) in the Supabase SQL Editor.
          </p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Loading...</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No photos yet. Until you add some, the gallery page shows the four workshop photos used elsewhere on the site.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((g, i) => (
              <li key={g.id} className="overflow-hidden rounded-xl border">
                <div className="relative aspect-[4/3] bg-muted">
                  <img src={g.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  <div className="absolute left-2 top-2 flex gap-1.5">
                    <Badge variant="secondary">{categoryLabel(g.category)}</Badge>
                    {g.size && <Badge variant="secondary">{g.size}</Badge>}
                    {!g.published && <Badge variant="outline" className="bg-white">Hidden</Badge>}
                  </div>
                </div>
                <div className="space-y-3 p-3">
                  <div className="min-h-[2.5rem]">
                    <p className={`line-clamp-2 text-sm ${g.caption ? "font-medium" : "italic text-muted-foreground"}`}>
                      {g.caption || "No caption yet"}
                    </p>
                    {g.location && <p className="text-xs text-muted-foreground">{g.location}</p>}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm">
                      <Switch checked={g.published} onCheckedChange={(v) => toggle(g, v)} /> Shown
                    </label>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" aria-label="Move later" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="icon" aria-label="Edit photo" onClick={() => openEdit(g)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="icon" aria-label="Delete photo" onClick={() => remove(g)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit photo</DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <img src={draft.image_url} alt="" className="max-h-56 w-full rounded-md bg-muted object-contain" />
              <div className="space-y-1.5">
                <Label htmlFor="gl-caption">Caption</Label>
                <Input
                  id="gl-caption"
                  placeholder="e.g. 12 computer tables for a training institute"
                  value={draft.caption}
                  maxLength={200}
                  onChange={(e) => set("caption", e.target.value)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="gl-loc">Location</Label>
                  <Input id="gl-loc" placeholder="e.g. Kandy" value={draft.location} maxLength={80} onChange={(e) => set("location", e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="gl-cat">Type of place</Label>
                  <Select value={draft.category} onValueChange={(v) => set("category", v as GalleryCategory)}>
                    <SelectTrigger id="gl-cat"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {GALLERY_CATEGORIES.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="gl-size">Table size</Label>
                <SizeSelect id="gl-size" value={draft.size} onChange={(v) => set("size", v)} />
                <p className="text-xs text-muted-foreground">Visitors can filter the gallery by size.</p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={draft.published} onCheckedChange={(v) => set("published", v)} /> Show on the gallery page
              </label>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDraft(null)} disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default GalleryManager;
