"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import CertificateIssuanceAdmin from "./CertificateIssuanceAdmin";
import CertificateRecordsAdmin from "./CertificateRecordsAdmin";
import CertificateStudioAdmin from "./CertificateStudioAdmin";
import { Loading } from "./ui";

export default function CertificatesAdminWorkspace({
  canIssue = true,
  canRevoke = true,
}: {
  canIssue?: boolean;
  canRevoke?: boolean;
}) {
  const [subTab, setSubTab] = useState<"studio" | "issuance" | "records">(
    "studio",
  );
  const [cohorts, setCohorts] = useState<any[]>([]);
  const [selectedCohortId, setSelectedCohortId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/cohorts", { credentials: "include" })
      .then(r => r.json())
      .then(json => {
        if (!active) return;
        const list = json?.cohorts || [];
        setCohorts(list);
        if (list.length > 0) {
          setSelectedCohortId(list[0].cohort.id);
        }
      })
      .catch(err => {
        toast.error(err?.message || "Could not load cohorts.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <Loading />;

  return (
    <div className="space-y-6">
      <div className="ii-surface-subtle ii-border flex w-fit flex-wrap gap-1 rounded-xl border p-1">
        <button
          type="button"
          onClick={() => setSubTab("studio")}
          className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            subTab === "studio"
              ? "ii-btn-primary"
              : "ii-text-muted hover:text-[var(--ii-ink)]"
          }`}
        >
          #6 Certificate Studio
        </button>
        <button
          type="button"
          onClick={() => setSubTab("issuance")}
          className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            subTab === "issuance"
              ? "ii-btn-primary"
              : "ii-text-muted hover:text-[var(--ii-ink)]"
          }`}
        >
          #7 Certificate Issuance
        </button>
        <button
          type="button"
          onClick={() => setSubTab("records")}
          className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            subTab === "records"
              ? "ii-btn-primary"
              : "ii-text-muted hover:text-[var(--ii-ink)]"
          }`}
        >
          #8 Certificate Records
        </button>
      </div>

      {subTab === "studio" && (
        <CertificateStudioAdmin
          cohorts={cohorts}
          selectedCohortId={selectedCohortId}
          onSelectCohort={setSelectedCohortId}
          canIssue={canIssue}
        />
      )}

      {subTab === "issuance" && (
        <CertificateIssuanceAdmin
          cohorts={cohorts}
          selectedCohortId={selectedCohortId}
          onSelectCohort={setSelectedCohortId}
          canIssue={canIssue}
        />
      )}

      {subTab === "records" && (
        <CertificateRecordsAdmin
          cohorts={cohorts}
          selectedCohortId={selectedCohortId}
          onSelectCohort={setSelectedCohortId}
          canIssue={canIssue}
          canRevoke={canRevoke}
        />
      )}
    </div>
  );
}
