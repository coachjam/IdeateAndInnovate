"use client";

import { Building2, Link2, Plus, Trash2, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { CohortAdminDetail } from "@modules/cohorts/service";
import type {
  IiCohortOrganisation,
  IiCohortPerson,
  IiOrganisation,
  IiPerson,
} from "@src/shared/db/schema/ii";
import { Area, Btn, Loading, Pick, Text, Toggle } from "./ui";

const PERSON_CATEGORIES: [string, string][] = [
  ["speaker", "Speaker"],
  ["host", "Host"],
  ["contributor", "Contributor"],
  ["special_guest", "Special Guest"],
  ["iconic_face", "Iconic Face"],
];

const ORG_CATEGORIES: [string, string][] = [
  ["partner", "Partner"],
  ["sponsor", "Sponsor"],
  ["affiliate", "Affiliate"],
];

const ORG_STATUSES: [string, string][] = [
  ["published", "Published"],
  ["approved", "Approved"],
  ["draft", "Draft"],
  ["archived", "Archived"],
];

export default function FacesAdmin() {
  const [subTab, setSubTab] = useState<"people" | "orgs" | "assign">("people");
  const [people, setPeople] = useState<IiPerson[]>([]);
  const [organisations, setOrganisations] = useState<IiOrganisation[]>([]);
  const [cohortPeople, setCohortPeople] = useState<IiCohortPerson[]>([]);
  const [cohortOrgs, setCohortOrgs] = useState<IiCohortOrganisation[]>([]);
  const [cohorts, setCohorts] = useState<CohortAdminDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Person form
  const [editingPersonId, setEditingPersonId] = useState<string | undefined>();
  const [pName, setPName] = useState("");
  const [pRole, setPRole] = useState("");
  const [pBio, setPBio] = useState("");
  const [pPortrait, setPPortrait] = useState("");
  const [pWebsite, setPWebsite] = useState("");
  const [pPublished, setPPublished] = useState(true);

  // Org form
  const [editingOrgId, setEditingOrgId] = useState<string | undefined>();
  const [oName, setOName] = useState("");
  const [oLogo, setOLogo] = useState("");
  const [oWebsite, setOWebsite] = useState("");
  const [oDesc, setODesc] = useState("");
  const [oStatus, setOStatus] = useState("published");

  // Assignment form
  const [assignCohortId, setAssignCohortId] = useState("");
  const [assignPersonId, setAssignPersonId] = useState("");
  const [assignPersonCategory, setAssignPersonCategory] = useState("speaker");
  const [assignPersonRole, setAssignPersonRole] = useState("");
  const [assignPersonTopic, setAssignPersonTopic] = useState("");
  const [assignOrgId, setAssignOrgId] = useState("");
  const [assignOrgCategory, setAssignOrgCategory] = useState("partner");
  const [assignOrgRole, setAssignOrgRole] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [peopleRes, cohortsRes] = await Promise.all([
        fetch("/api/admin/people", { credentials: "include" }),
        fetch("/api/admin/cohorts", { credentials: "include" }),
      ]);
      const pData = await peopleRes.json();
      if (!peopleRes.ok || !pData.ok) {
        throw new Error(pData.error || "Failed to load people directory.");
      }
      setPeople(pData.people || []);
      setOrganisations(pData.organisations || []);
      setCohortPeople(pData.cohortPeople || []);
      setCohortOrgs(pData.cohortOrganisations || []);

      if (cohortsRes.ok) {
        const cData = await cohortsRes.json();
        const list = (cData.cohorts || []) as CohortAdminDetail[];
        setCohorts(list);
        if (!assignCohortId && list[0]) {
          setAssignCohortId(list[0].cohort.id);
        }
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to load Faces of I&I.");
    } finally {
      setLoading(false);
    }
  }, [assignCohortId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const savePerson = async () => {
    if (!pName.trim()) return toast.error("Full name is required.");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "save_person",
          personId: editingPersonId,
          payload: {
            fullName: pName.trim(),
            roleDesignation: pRole.trim(),
            bio: pBio.trim(),
            portraitAssetUrl: pPortrait.trim() || null,
            websiteUrl: pWebsite.trim() || null,
            isPublished: pPublished,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Person profile saved.");
      setEditingPersonId(undefined);
      setPName("");
      setPRole("");
      setPBio("");
      setPPortrait("");
      setPWebsite("");
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || "Could not save person.");
    } finally {
      setBusy(false);
    }
  };

  const saveOrg = async () => {
    if (!oName.trim()) return toast.error("Organisation name is required.");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "save_organisation",
          organisationId: editingOrgId,
          payload: {
            officialName: oName.trim(),
            logoAssetUrl: oLogo.trim() || null,
            websiteUrl: oWebsite.trim() || null,
            approvedDescription: oDesc.trim(),
            profileStatus: oStatus,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Organisation profile saved.");
      setEditingOrgId(undefined);
      setOName("");
      setOLogo("");
      setOWebsite("");
      setODesc("");
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || "Could not save organisation.");
    } finally {
      setBusy(false);
    }
  };

  const assignPerson = async () => {
    if (!assignCohortId || !assignPersonId) {
      return toast.error("Select both a cohort and a person.");
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "assign_person",
          payload: {
            cohortId: assignCohortId,
            personId: assignPersonId,
            category: assignPersonCategory,
            roleTitle: assignPersonRole.trim(),
            sessionTopic: assignPersonTopic.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Person assigned to cohort.");
      setAssignPersonRole("");
      setAssignPersonTopic("");
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || "Could not assign person.");
    } finally {
      setBusy(false);
    }
  };

  const assignOrg = async () => {
    if (!assignCohortId || !assignOrgId) {
      return toast.error("Select both a cohort and an organisation.");
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "assign_organisation",
          payload: {
            cohortId: assignCohortId,
            organisationId: assignOrgId,
            category: assignOrgCategory,
            roleTitle: assignOrgRole.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Organisation assigned to cohort.");
      setAssignOrgRole("");
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || "Could not assign organisation.");
    } finally {
      setBusy(false);
    }
  };

  const unassign = async (kind: "person" | "organisation", assignmentId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/people", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ kind, assignmentId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error);
      toast.success("Assignment removed.");
      await loadAll();
    } catch (e: any) {
      toast.error(e?.message || "Failed to remove assignment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div>
        <div className="ii-text-accent text-xs font-semibold uppercase tracking-[.18em]">
          Faces of I&amp;I
        </div>
        <h2 className="ii-heading font-display mt-2 text-2xl font-semibold sm:text-3xl">
          People, Organisations &amp; Cohort Roles
        </h2>
        <p className="ii-text-muted mt-1 text-sm">
          Maintain single source-of-truth profiles and assign people or organisations to multiple roles across cohorts without creating duplicate cards.
        </p>
      </div>

      <div className="ii-surface-subtle ii-border mt-6 flex w-fit flex-wrap gap-1 rounded-xl border p-1">
        <button
          type="button"
          onClick={() => setSubTab("people")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${subTab === "people" ? "ii-btn-primary" : "ii-text-muted"}`}
        >
          <Users className="h-4 w-4" /> People ({people.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("orgs")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${subTab === "orgs" ? "ii-btn-primary" : "ii-text-muted"}`}
        >
          <Building2 className="h-4 w-4" /> Organisations ({organisations.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("assign")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${subTab === "assign" ? "ii-btn-primary" : "ii-text-muted"}`}
        >
          <Link2 className="h-4 w-4" /> Cohort Assignments
        </button>
      </div>

      {loading ? (
        <Loading />
      ) : subTab === "people" ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[.9fr_1.1fr]">
          <div className="glass space-y-4 rounded-2xl p-5">
            <h3 className="ii-heading font-display font-semibold">
              {editingPersonId ? "Edit person profile" : "Add person profile"}
            </h3>
            <Text label="Full Name" required value={pName} onChange={setPName} />
            <Text label="Role / Designation" value={pRole} onChange={setPRole} />
            <Text label="Portrait URL" value={pPortrait} onChange={setPPortrait} />
            <Text label="Website URL" value={pWebsite} onChange={setPWebsite} />
            <Area label="Bio" rows={3} value={pBio} onChange={setPBio} />
            <Toggle label="Published" checked={pPublished} onChange={setPPublished} />
            <div className="flex gap-2">
              <Btn busy={busy} onClick={savePerson}>
                <Plus className="h-4 w-4" /> Save Person
              </Btn>
              {editingPersonId && (
                <Btn
                  variant="ghost"
                  onClick={() => {
                    setEditingPersonId(undefined);
                    setPName("");
                    setPRole("");
                    setPBio("");
                    setPPortrait("");
                    setPWebsite("");
                  }}
                >
                  Cancel
                </Btn>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {people.map(person => (
              <div
                key={person.id}
                className="glass flex items-center justify-between gap-4 rounded-2xl p-4"
              >
                <div className="min-w-0">
                  <div className="ii-text truncate font-semibold">{person.fullName}</div>
                  <div className="ii-text-subtle truncate text-xs">
                    {person.roleDesignation || "No designation"} ·{" "}
                    {person.isPublished ? "Published" : "Hidden"}
                  </div>
                </div>
                <Btn
                  variant="ghost"
                  onClick={() => {
                    setEditingPersonId(person.id);
                    setPName(person.fullName);
                    setPRole(person.roleDesignation);
                    setPBio(person.bio);
                    setPPortrait(person.portraitAssetUrl ?? "");
                    setPWebsite(person.websiteUrl ?? "");
                    setPPublished(person.isPublished);
                  }}
                >
                  Edit
                </Btn>
              </div>
            ))}
          </div>
        </div>
      ) : subTab === "orgs" ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[.9fr_1.1fr]">
          <div className="glass space-y-4 rounded-2xl p-5">
            <h3 className="ii-heading font-display font-semibold">
              {editingOrgId ? "Edit organisation" : "Add organisation"}
            </h3>
            <Text label="Official Name" required value={oName} onChange={setOName} />
            <Text label="Logo URL" value={oLogo} onChange={setOLogo} />
            <Text label="Website URL" value={oWebsite} onChange={setOWebsite} />
            <Pick
              label="Profile Status"
              value={oStatus}
              onChange={setOStatus}
              options={ORG_STATUSES}
            />
            <Area label="Approved Description" rows={3} value={oDesc} onChange={setODesc} />
            <div className="flex gap-2">
              <Btn busy={busy} onClick={saveOrg}>
                <Plus className="h-4 w-4" /> Save Organisation
              </Btn>
              {editingOrgId && (
                <Btn
                  variant="ghost"
                  onClick={() => {
                    setEditingOrgId(undefined);
                    setOName("");
                    setOLogo("");
                    setOWebsite("");
                    setODesc("");
                  }}
                >
                  Cancel
                </Btn>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {organisations.map(org => (
              <div
                key={org.id}
                className="glass flex items-center justify-between gap-4 rounded-2xl p-4"
              >
                <div className="min-w-0">
                  <div className="ii-text truncate font-semibold">{org.officialName}</div>
                  <div className="ii-text-subtle truncate text-xs">
                    Status: {org.profileStatus}
                  </div>
                </div>
                <Btn
                  variant="ghost"
                  onClick={() => {
                    setEditingOrgId(org.id);
                    setOName(org.officialName);
                    setOLogo(org.logoAssetUrl ?? "");
                    setOWebsite(org.websiteUrl ?? "");
                    setODesc(org.approvedDescription);
                    setOStatus(org.profileStatus);
                  }}
                >
                  Edit
                </Btn>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="glass rounded-2xl p-5">
            <Pick
              label="Select Cohort"
              value={assignCohortId}
              onChange={setAssignCohortId}
              options={cohorts.map(c => [c.cohort.id, c.cohort.title])}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass space-y-4 rounded-2xl p-5">
              <h3 className="ii-heading font-display font-semibold">
                Assign Person Role to Cohort
              </h3>
              <Pick
                label="Person"
                value={assignPersonId}
                onChange={setAssignPersonId}
                options={[["", "Select person…"], ...people.map(p => [p.id, p.fullName] as [string, string])]}
              />
              <Pick
                label="Category"
                value={assignPersonCategory}
                onChange={setAssignPersonCategory}
                options={PERSON_CATEGORIES}
              />
              <Text
                label="Display Role Title (optional)"
                value={assignPersonRole}
                onChange={setAssignPersonRole}
                placeholder="Keynote Speaker / Lead Host"
              />
              <Text
                label="Session Topic (optional)"
                value={assignPersonTopic}
                onChange={setAssignPersonTopic}
              />
              <Btn busy={busy} onClick={assignPerson}>
                Assign Person Role
              </Btn>

              <div className="ii-border space-y-2 border-t pt-4">
                {cohortPeople
                  .filter(cp => !assignCohortId || cp.cohortId === assignCohortId)
                  .map(cp => {
                    const p = people.find(x => x.id === cp.personId);
                    return (
                      <div
                        key={cp.id}
                        className="ii-border flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                      >
                        <div>
                          <div className="ii-text font-semibold">
                            {p?.fullName || cp.personId}
                          </div>
                          <div className="ii-text-subtle">
                            {cp.category} {cp.roleTitle ? `· ${cp.roleTitle}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => unassign("person", cp.id)}
                          className="ii-status-danger rounded-lg border p-1.5"
                          aria-label="Remove person assignment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="glass space-y-4 rounded-2xl p-5">
              <h3 className="ii-heading font-display font-semibold">
                Assign Organisation to Cohort
              </h3>
              <Pick
                label="Organisation"
                value={assignOrgId}
                onChange={setAssignOrgId}
                options={[["", "Select organisation…"], ...organisations.map(o => [o.id, o.officialName] as [string, string])]}
              />
              <Pick
                label="Category"
                value={assignOrgCategory}
                onChange={setAssignOrgCategory}
                options={ORG_CATEGORIES}
              />
              <Text
                label="Role Label (optional)"
                value={assignOrgRole}
                onChange={setAssignOrgRole}
                placeholder="Community Sponsor"
              />
              <Btn busy={busy} onClick={assignOrg}>
                Assign Organisation
              </Btn>

              <div className="ii-border space-y-2 border-t pt-4">
                {cohortOrgs
                  .filter(co => !assignCohortId || co.cohortId === assignCohortId)
                  .map(co => {
                    const org = organisations.find(x => x.id === co.organisationId);
                    return (
                      <div
                        key={co.id}
                        className="ii-border flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                      >
                        <div>
                          <div className="ii-text font-semibold">
                            {org?.officialName || co.organisationId}
                          </div>
                          <div className="ii-text-subtle">
                            {co.category} {co.roleTitle ? `· ${co.roleTitle}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => unassign("organisation", co.id)}
                          className="ii-status-danger rounded-lg border p-1.5"
                          aria-label="Remove organisation assignment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
