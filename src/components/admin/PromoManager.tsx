import React, { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { parsePromo, Promo, PromoPlacement, promoIsLive, useSiteSettings } from "@/hooks/useSiteSettings";
import { safeLink } from "@/components/promo/promo";
import { deleteUploadedImage, uploadImage } from "@/lib/uploadImage";

const PLACEMENTS: { id: PromoPlacement; label: string; hint: string }[] = [
  { id: "banner", label: "Banner", hint: "A strip at the top of every page" },
  { id: "popup", label: "Popup", hint: "Opens once per visitor, a few seconds after they arrive" },
  { id: "both", label: "Banner and popup", hint: "Both of the above" },
];

const toRow = (p: Promo) => ({
  enabled: p.enabled,
  placement: p.placement,
  headline: p.headline.trim(),
  message: p.message.trim(),
  code: p.code.trim().toUpperCase(),
  cta_label: p.ctaLabel.trim(),
  cta_link: p.ctaLink.trim(),
  image_url: p.imageUrl,
  starts_at: p.startsAt,
  ends_at: p.endsAt,
});

const status = (p: Promo) => {
  if (!p.enabled) return { label: "Off", variant: "secondary" as const };
  if (!p.headline) return { label: "Needs a headline", variant: "destructive" as const };
  if (promoIsLive(p)) return { label: "Showing now", variant: "default" as const };
  return { label: p.startsAt && new Date(`${p.startsAt}T00:00:00`) > new Date() ? "Scheduled" : "Ended", variant: "outline" as const };
};

const PromoManager: React.FC = () => {
  const qc = useQueryClient();
  const { data, isFetching } = useSiteSettings();
  const [draft, setDraft] = useState<Promo | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const saved = parsePromo(data?.promo);

  // Start from the saved offer once the fresh copy has loaded.
  useEffect(() => {
    if (!draft && !isFetching) setDraft(parsePromo(data?.promo));
  }, [data, isFetching, draft]);

  if (!draft) return <p className="text-sm text-muted-foreground">Loading...</p>;

  const set = <K extends keyof Promo>(k: K, v: Promo[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const dirty = JSON.stringify(toRow(draft)) !== JSON.stringify(toRow(saved));

  const handleImage = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImage(file, "promos", 1400);
      set("imageUrl", url);
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = async (next: Promo = draft) => {
    if (next.enabled && !next.headline.trim()) return toast.error("Add a headline before switching the offer on");
    if (next.ctaLink.trim() && !safeLink(next.ctaLink.trim())) {
      return toast.error("The button link must start with / (a page on this site) or https://");
    }
    if (next.startsAt && next.endsAt && next.endsAt < next.startsAt) return toast.error("The end date is before the start date");
    setSaving(true);
    const { error } = await (supabase as any).from("site_content").upsert({ key: "promo", value: toRow(next) }, { onConflict: "key" });
    setSaving(false);
    if (error) return toast.error(error.message);
    if (saved.imageUrl && saved.imageUrl !== next.imageUrl) deleteUploadedImage(saved.imageUrl).catch(() => undefined);
    setDraft({ ...next, code: next.code.trim().toUpperCase() });
    await qc.invalidateQueries({ queryKey: ["site_settings"] });
    toast.success(next.enabled ? "Offer saved. Visitors see it within a minute." : "Offer saved");
  };

  const s = status(saved);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 space-y-0 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex flex-wrap items-center gap-3">
            Discount offer <Badge variant={s.variant}>{s.label}</Badge>
          </CardTitle>
          <CardDescription className="mt-1.5 max-w-[62ch]">
            Show an offer to every visitor as a banner, a popup or both. Codes are shown to customers but not applied
            automatically: take the discount off when you confirm the order.
          </CardDescription>
        </div>
        <label className="flex shrink-0 items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium">
          <Switch
            checked={draft.enabled}
            onCheckedChange={(v) => {
              const next = { ...draft, enabled: v };
              setDraft(next);
              save(next);
            }}
            disabled={saving}
          />
          {draft.enabled ? "On" : "Off"}
        </label>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label>Where it shows</Label>
          <RadioGroup value={draft.placement} onValueChange={(v) => set("placement", v as PromoPlacement)} className="grid gap-2 sm:grid-cols-3">
            {PLACEMENTS.map((p) => (
              <label key={p.id} htmlFor={`pl-${p.id}`} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:checked]:border-ink">
                <RadioGroupItem id={`pl-${p.id}`} value={p.id} className="mt-0.5" />
                <span>
                  <span className="block text-sm font-medium">{p.label}</span>
                  <span className="block text-xs text-muted-foreground">{p.hint}</span>
                </span>
              </label>
            ))}
          </RadioGroup>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="pr-head">Headline *</Label>
            <Input id="pr-head" placeholder="e.g. 10% off office tables this month" maxLength={120} value={draft.headline} onChange={(e) => set("headline", e.target.value)} />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="pr-msg">Details</Label>
            <Textarea
              id="pr-msg"
              rows={2}
              maxLength={400}
              placeholder="e.g. On orders of 5 tables or more. Mention the code when you order."
              value={draft.message}
              onChange={(e) => set("message", e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Shown in the popup, and beside the headline in the banner on wide screens.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-code">Discount code</Label>
            <Input id="pr-code" className="uppercase" placeholder="e.g. OFFICE10" maxLength={40} value={draft.code} onChange={(e) => set("code", e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pr-start">First day</Label>
              <Input id="pr-start" type="date" value={draft.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pr-end">Last day</Label>
              <Input id="pr-end" type="date" value={draft.endsAt} min={draft.startsAt || undefined} onChange={(e) => set("endsAt", e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-cta">Button text</Label>
            <Input id="pr-cta" placeholder="Shop tables" maxLength={40} value={draft.ctaLabel} onChange={(e) => set("ctaLabel", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pr-link">Button link</Label>
            <Input id="pr-link" placeholder="/shop" maxLength={300} value={draft.ctaLink} onChange={(e) => set("ctaLink", e.target.value)} />
            <p className="text-xs text-muted-foreground">A page on this site, like /shop or /design, or a full https:// link.</p>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Popup photo (optional)</Label>
          <div className="flex flex-wrap items-center gap-3">
            {draft.imageUrl ? (
              <div className="relative">
                <img src={draft.imageUrl} alt="" className="h-24 w-40 rounded-md bg-muted object-cover" />
                <button
                  type="button"
                  onClick={() => set("imageUrl", "")}
                  aria-label="Remove photo"
                  className="absolute -right-2 -top-2 rounded-full bg-black/70 p-1 text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : null}
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
              {draft.imageUrl ? "Change photo" : "Add photo"}
            </Button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => handleImage(e.target.files)} />
          </div>
          <p className="text-xs text-muted-foreground">A real photo of the tables on offer. Wide photos work best.</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t pt-5">
          <Button onClick={() => save()} disabled={saving || uploading || !dirty}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save offer
          </Button>
          {dirty && (
            <Button variant="ghost" onClick={() => setDraft(saved)} disabled={saving}>
              Discard changes
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            A visitor who closes the offer won't see it again until you change the headline, details, code or dates.
          </p>
        </div>
      </CardContent>
    </Card>
  );
};

export default PromoManager;
