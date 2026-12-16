import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseDelivery, useSiteSettings } from "@/hooks/useSiteSettings";
import { formatPrice } from "@/lib/format";

type Form = {
  westernFee: string;
  courierFee: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
};

const FEE = /^\d{1,7}(\.\d{1,2})?$/;

const DeliveryManager: React.FC = () => {
  const qc = useQueryClient();
  const { data, isFetching } = useSiteSettings();
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (form || isFetching) return;
    const d = parseDelivery(data?.delivery);
    setForm({
      westernFee: String(d.westernFee),
      courierFee: String(d.courierFee),
      bankName: d.bankName,
      accountName: d.accountName,
      accountNumber: d.accountNumber,
      branch: d.branch,
    });
  }, [data, isFetching, form]);

  if (!form) return <p className="text-sm text-muted-foreground">Loading...</p>;

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const courier = Number(form.courierFee) || 0;
  const bankMissing = courier > 0 && !(form.bankName.trim() && form.accountName.trim() && form.accountNumber.trim());

  const save = async () => {
    const western = form.westernFee.trim() || "0";
    const other = form.courierFee.trim() || "0";
    if (!FEE.test(western) || !FEE.test(other)) return toast.error("Fees must be amounts in rupees, like 2500");
    if (bankMissing) return toast.error("Add the bank name, account name and account number so customers can pay the courier fee");
    setSaving(true);
    const value = {
      western_fee: Number(western),
      courier_fee: Number(other),
      bank_name: form.bankName.trim(),
      account_name: form.accountName.trim(),
      account_number: form.accountNumber.trim(),
      branch: form.branch.trim(),
    };
    const { error } = await (supabase as any).from("site_content").upsert({ key: "delivery", value }, { onConflict: "key" });
    setSaving(false);
    if (error) return toast.error(error.message);
    await qc.invalidateQueries({ queryKey: ["site_settings"] });
    toast.success("Delivery settings saved");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Delivery and courier fee</CardTitle>
        <CardDescription className="max-w-[66ch]">
          Orders outside the Western Province pay the courier fee. Cash-on-delivery and WhatsApp orders are confirmed
          only after the customer deposits it to your bank account; card payments include it. The database uses these
          same figures when it saves an order, so the price can't be changed in the browser.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="dl-west">Western Province delivery (Rs.)</Label>
            <Input id="dl-west" inputMode="decimal" value={form.westernFee} onChange={set("westernFee")} />
            <p className="text-xs text-muted-foreground">Colombo, Gampaha and Kalutara. 0 shows as free delivery.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dl-courier">Courier fee, other districts (Rs.)</Label>
            <Input id="dl-courier" inputMode="decimal" value={form.courierFee} onChange={set("courierFee")} />
            <p className="text-xs text-muted-foreground">
              {courier > 0
                ? `Customers outside the Western Province deposit ${formatPrice(courier)} before you confirm their order.`
                : "0 means free delivery and no deposit outside the Western Province."}
            </p>
          </div>
        </section>

        <section className="space-y-4 border-t pt-6">
          <div>
            <h3 className="font-semibold">Bank account for courier fee deposits</h3>
            <p className="text-sm text-muted-foreground">Shown to the customer after they place an order that needs a deposit.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="dl-bank">Bank</Label>
              <Input id="dl-bank" placeholder="e.g. Commercial Bank" maxLength={100} value={form.bankName} onChange={set("bankName")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dl-branch">Branch</Label>
              <Input id="dl-branch" maxLength={100} value={form.branch} onChange={set("branch")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dl-name">Account name</Label>
              <Input id="dl-name" maxLength={100} value={form.accountName} onChange={set("accountName")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dl-number">Account number</Label>
              <Input id="dl-number" inputMode="numeric" maxLength={50} value={form.accountNumber} onChange={set("accountNumber")} />
            </div>
          </div>
          {bankMissing && <p className="text-sm font-medium text-destructive">Add the bank details before saving a courier fee.</p>}
        </section>

        <div className="border-t pt-5">
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save delivery settings
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default DeliveryManager;
