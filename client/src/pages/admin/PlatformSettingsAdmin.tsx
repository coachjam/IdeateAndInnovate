"use client";

import { Save, Settings } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { IiSiteSettings } from "@src/shared/db/schema/ii";
import { Btn, Loading, Section, Text } from "./ui";

export default function PlatformSettingsAdmin() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [supportEmail, setSupportEmail] = useState("");
  const [supportWhatsapp, setSupportWhatsapp] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState("NGN");
  const [minContributionNaira, setMinContributionNaira] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/content", { credentials: "include" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to load platform settings.");
      }
      const s = data.settings as IiSiteSettings;
      setSupportEmail(s.supportEmail ?? "");
      setSupportWhatsapp(s.supportWhatsapp ?? "");
      setDefaultCurrency(s.defaultCurrency || "NGN");
      setMinContributionNaira(
        typeof s.defaultMinimumContributionKobo === "number"
          ? String(Math.round(s.defaultMinimumContributionKobo / 100))
          : "",
      );
    } catch (e: any) {
      toast.error(e?.message || "Could not load platform settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      const numericNaira = minContributionNaira.trim()
        ? Number(minContributionNaira)
        : null;
      if (numericNaira !== null && (!Number.isFinite(numericNaira) || numericNaira < 0)) {
        throw new Error("Enter a valid minimum contribution amount.");
      }
      const res = await fetch("/api/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          supportEmail: supportEmail.trim(),
          supportWhatsapp: supportWhatsapp.trim(),
          defaultCurrency: defaultCurrency.trim() || "NGN",
          defaultMinimumContributionKobo:
            numericNaira === null ? null : Math.round(numericNaira * 100),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Platform settings saved.");
      await load();
    } catch (e: any) {
      toast.error(e?.message || "Save failed.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
            Governance &amp; Configuration
          </div>
          <h1 className="ii-heading font-display mt-2 flex items-center gap-3 text-3xl font-semibold sm:text-4xl">
            <Settings className="ii-text-accent h-7 w-7" /> Platform Settings
          </h1>
          <p className="ii-text-muted mt-2 text-sm">
            Global support channels and financial contribution defaults across IDEATE &amp; INNOVATE.
          </p>
        </div>
        <Btn busy={busy} onClick={save}>
          <Save className="h-4 w-4" /> Save Settings
        </Btn>
      </div>

      <Section title="Support & Contact Defaults">
        <Text
          label="Support Email"
          type="email"
          value={supportEmail}
          onChange={setSupportEmail}
          placeholder="support@ideateandinnovate.org"
        />
        <Text
          label="Support WhatsApp"
          value={supportWhatsapp}
          onChange={setSupportWhatsapp}
          placeholder="+234..."
        />
      </Section>

      <Section title="Partnership Financial Defaults">
        <Text
          label="Default Currency"
          value={defaultCurrency}
          onChange={setDefaultCurrency}
          placeholder="NGN"
        />
        <Text
          label="Default Minimum Contribution (Major Units)"
          type="number"
          value={minContributionNaira}
          onChange={setMinContributionNaira}
          placeholder="e.g. 50000"
          hint="Stored internally as kobo (minor units) for payment-gateway accuracy."
        />
      </Section>
    </div>
  );
}
