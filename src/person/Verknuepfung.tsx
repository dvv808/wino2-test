import { useEffect, useMemo, useState } from "react";
import * as a from "../assets/index";
import { ContextMenu, Icon, Snackbar, type ContextItem } from "../ui";
import { useWorkflow } from "../workflow";
import { COMPANY_DIRECTORY, companyAddressLine } from "./company";
import { DeleteCard } from "./DeleteCard";
import { FAMILY_CANDIDATES, FAMILY_ROLES, familyKindLabel, familyMember, type FamilyKind, type FamilyMemberId } from "./family";
import { confirmedLinksFor, draftLinksFor, familyRoleFor, otherMemberOf, useFamilyLinks } from "./familyLinks";
import { Field, PartnerSearch, Select } from "./forms";
import {
  groupMembers,
  isEstablishedGroup,
  isFilePartner,
  isPublished,
  konzernTabCount,
  partyAddressLine,
  partyChip,
  honorarWarningFor,
  partyHonorarLine,
  partyKindOf,
  partyMeta,
  partyName,
  rememberParty,
  useKonzernLinks,
  type KonzernLink,
  type PartyKind,
} from "./konzernLinks";
import { allPartnerFiles, getPartner } from "./partners";
import { useCompanyGroups } from "./companyGroups";
import { isComplete, linksFor, otherSide, useSonstigeLinks } from "./sonstigeLinks";

type Tab = "familie" | "konzern" | "sonstiges";
type Toast = { message: string; tone?: "ok" | "warn"; undo?: () => void };

function Avatar({ glyph }: { glyph: string }) {
  return (
    <span className="vk-avatar">
      <img src={a.avatarBg} alt="" />
      <img className="glyph" src={glyph} alt="" />
    </span>
  );
}

function kindChipClass(kind: FamilyKind) {
  return `chip ${kind}`;
}

function partyChipClass(id: string) {
  return partyChip(id) === "Kunde" ? "chip kunde" : "chip";
}

function MemberCard({
  caption,
  captionIcon,
  chip,
  chipClass,
  name,
  meta,
  honorar,
  note,
  glyph,
  selected,
  draft,
  empty,
  menuItems,
  onSelect,
  onOpen,
}: {
  caption: string;
  captionIcon?: string;
  chip?: string;
  chipClass?: string;
  name: string;
  meta?: string;
  honorar?: string;
  /** Sonstiges: the Notiz under the card (Figma 22715:142985). */
  note?: { label: string; text: string };
  glyph: string;
  selected?: boolean;
  draft?: boolean;
  empty?: boolean;
  menuItems?: ContextItem[];
  onSelect?: () => void;
  onOpen?: () => void;
}) {
  return (
    <article
      className={`vk-card${selected ? " selected" : ""}${draft || empty ? " draft" : ""}`}
      onClick={onSelect}
    >
      <header className="vk-card-head">
        <span className="vk-card-caption">
          {captionIcon ? <Icon src={captionIcon} size={18} /> : null}
          {caption}
        </span>
        {menuItems?.length ? (
          <span onClick={(event) => event.stopPropagation()}>
            <ContextMenu items={menuItems} label={`${name} Aktionen`} />
          </span>
        ) : null}
      </header>
      <div className="vk-card-body">
        <Avatar glyph={glyph} />
        <div className="vk-card-copy">
          {chip ? <span className={chipClass ?? "chip"}>{chip}</span> : null}
          <strong>{name}</strong>
          {meta ? <small>{meta}</small> : null}
          {honorar ? <small>{honorar}</small> : null}
        </div>
        {onOpen ? (
          <button
            type="button"
            className="vk-card-open"
            aria-label={`${name} öffnen`}
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
          >
            <Icon src={a.openTab} size={20} />
          </button>
        ) : (
          <span className="vk-card-open">
            <Icon src={a.openTab} size={20} />
          </span>
        )}
      </div>
      {note ? (
        <div className="vk-card-note">
          <small>{note.label}</small>
          <p>{note.text}</p>
        </div>
      ) : null}
    </article>
  );
}

function suggestionLead(link: { label: string; ownerKind: PartyKind }, sourceId: string, viewerId: string) {
  const source = partyName(sourceId);
  const viewer = partyName(viewerId);
  const label = link.label.trim().toLowerCase();
  if (link.ownerKind === "person" || partyKindOf(sourceId) === "person") {
    if (label.includes("geschäft")) return `${source} ist in der Geschäftsführung von ${viewer}`;
    if (label.includes("aufsicht")) return `${source} ist im Aufsichtsrat von ${viewer}`;
    return `${source} ist ${link.label.trim() || "verknüpft"} von ${viewer}`;
  }
  if (label.includes("beteil")) return `${viewer} ist beteiligt an`;
  if (label.includes("kooper")) return `${viewer} kooperiert mit`;
  if (label.includes("gesell")) return `${source} ist Gesellschafter von ${viewer}`;
  return `${viewer} ist verknüpft mit`;
}

function SuggestionCard({
  lead,
  caption,
  chip,
  chipClass,
  name,
  meta,
  glyph,
  onOpen,
  onAccept,
  onDecline,
}: {
  lead: string;
  caption: string;
  chip?: string;
  chipClass?: string;
  name: string;
  meta?: string;
  glyph: string;
  onOpen?: () => void;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <div className="vk-suggest-item">
      <p className="vk-suggest-item-lead">{lead}</p>
      <article className="vk-suggestion">
        <header className="vk-card-head">
          <span className="vk-card-caption">{caption}</span>
          <span onClick={(event) => event.stopPropagation()}>
            <ContextMenu
              items={[{ label: "Ablehnen", icon: a.menuUnlink, danger: true, onSelect: onDecline }]}
              label={`${name} Aktionen`}
            />
          </span>
        </header>
        <div className="vk-card-body">
          <Avatar glyph={glyph} />
          <div className="vk-card-copy">
            {chip ? <span className={chipClass ?? "chip"}>{chip}</span> : null}
            <strong>{name}</strong>
            {meta ? <small>{meta}</small> : null}
          </div>
          {onOpen ? (
            <button type="button" className="vk-card-open" aria-label={`${name} öffnen`} onClick={onOpen}>
              <Icon src={a.openTab} size={20} />
            </button>
          ) : (
            <span className="vk-card-open">
              <Icon src={a.openTab} size={20} />
            </span>
          )}
        </div>
        <button type="button" className="btn-primary vk-suggest-take" onClick={onAccept}>
          Übernehmen
        </button>
      </article>
    </div>
  );
}

function Toggle({
  on,
  onToggle,
}: {
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button type="button" className={on ? "vk-toggle on" : "vk-toggle"} aria-pressed={on} onClick={onToggle}>
      <span>
        <strong>Konzern festlegen</strong>
        <small>Diesen Partner als Konzern festlegen</small>
      </span>
      <span className="vk-switch" />
    </button>
  );
}

function FamilyTab({
  memberId,
  initialId,
}: {
  memberId: FamilyMemberId;
  initialId?: string | null;
}) {
  const { openPartnerBeside } = useWorkflow();
  const { links, relatedIds, startDraft, updateLabel, updatePartner, acceptLink, unlinkLink, restoreLink } = useFamilyLinks();
  const [selectedId, setSelectedId] = useState<string | null>(initialId ?? null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const confirmed = confirmedLinksFor(links, memberId);
  const drafts = draftLinksFor(links, memberId);
  const draft = drafts.find((link) => link.partnerId === null) ?? drafts[0] ?? null;
  const effectiveId = selectedId ?? draft?.id ?? confirmed[0]?.id ?? null;
  const editing =
    effectiveId === draft?.id ? draft : effectiveId ? confirmed.find((link) => link.id === effectiveId) ?? null : null;
  const isNew = editing?.partnerId === null;
  const ownsEditing = !editing || editing.ownerId === memberId;
  const otherId = editing && !isNew ? otherMemberOf(editing, memberId) : null;
  const related = relatedIds(memberId);
  const options = useMemo(
    () =>
      FAMILY_CANDIDATES.filter((candidate) => {
        if (candidate.id === memberId) return false;
        if (otherId && candidate.id === otherId) return true;
        return !related.has(candidate.id);
      }),
    [memberId, otherId, related],
  );

  const deleting = pendingDelete ? links.find((link) => link.id === pendingDelete) ?? null : null;
  const role = editing ? familyRoleFor(editing, memberId) : "";
  const deletingName = deleting?.partnerId
    ? familyMember(deleting.ownerId === memberId ? deleting.partnerId : deleting.ownerId).name
    : "";

  useEffect(() => {
    if (confirmed.length === 0 && drafts.length === 0) {
      setSelectedId(startDraft(memberId));
    }
  }, [confirmed.length, drafts.length, memberId, startDraft]);

  return (
    <>
      <section className="vk-form-card">
        <div className="block">
          <span className="field-label">Partner</span>
          <PartnerSearch
            key={editing?.id ?? "none"}
            value={otherId ? familyMember(otherId).name : ""}
            options={options.map((option) => ({
              name: option.name,
              detail: [option.born, option.address].filter(Boolean).join(" · "),
            }))}
            onChange={(name) => {
              if (editing && !ownsEditing) return;
              const picked = options.find((option) => option.name === name)?.id;
              if (!picked || picked === otherId) return;
              const id = editing?.id ?? startDraft(memberId);
              if (!editing) setSelectedId(id);
              updatePartner(id, memberId, picked);
            }}
          />
        </div>
        <Field label="Beziehung" required>
          <Select
            value={role}
            options={role && !FAMILY_ROLES.includes(role) ? [role, ...FAMILY_ROLES] : FAMILY_ROLES}
            placeholder="Beziehung auswählen"
            onChange={(value) => {
              if (editing && !ownsEditing) return;
              const id = editing?.id ?? startDraft(memberId);
              if (!editing) setSelectedId(id);
              updateLabel(id, value);
            }}
          />
        </Field>
      </section>

      <ListPanel title="Verknüpfung: Familie" onAdd={() => setSelectedId(startDraft(memberId))}>
        {confirmed.map((link) => {
          const other = otherMemberOf(link, memberId);
          const member = familyMember(other);
          return (
            <MemberCard
              key={link.id}
              caption={familyRoleFor(link, memberId) || "Nicht definiert"}
              chip={familyKindLabel(member.kind)}
              chipClass={kindChipClass(member.kind)}
              name={member.name}
              meta={[member.born, member.address].filter(Boolean).join(" · ")}
              glyph={a.clientBlank}
              selected={effectiveId === link.id}
              onSelect={() => setSelectedId(link.id)}
              onOpen={() => openPartnerBeside(other)}
              menuItems={[
                ...(link.ownerId === memberId
                  ? [{ label: "Editieren", icon: a.menuEdit, onSelect: () => setSelectedId(link.id) }]
                  : []),
                { label: "Verknüpfung auflösen", icon: a.menuUnlink, danger: true, onSelect: () => setPendingDelete(link.id) },
              ]}
            />
          );
        })}
        {drafts.map((link) => {
          const partner = link.partnerId ? familyMember(link.partnerId) : null;
          return (
            <MemberCard
              key={link.id}
              caption={link.label.trim() || "Nicht definiert"}
              chip={partner ? familyKindLabel(partner.kind) : undefined}
              chipClass={partner ? kindChipClass(partner.kind) : undefined}
              name={partner?.name ?? "-"}
              meta={partner ? [partner.born, partner.address].filter(Boolean).join(" · ") : undefined}
              glyph={a.clientBlank}
              draft
              selected={effectiveId === link.id}
              onSelect={() => setSelectedId(link.id)}
            />
          );
        })}
        {confirmed.length === 0 && drafts.length === 0 ? (
          <MemberCard
            caption="Keine Verknüpfung vorhanden"
            name="-"
            meta=""
            glyph={a.clientBlank}
            empty
            onSelect={() => setSelectedId(startDraft(memberId))}
          />
        ) : null}
      </ListPanel>

      {toast ? (
        <Snackbar message={toast.message} tone={toast.tone} onUndo={toast.undo} onClose={() => setToast(null)} />
      ) : null}
      {deleting ? (
        <DeleteCard
          title="Verknüpfung"
          action="auflösen"
          name={deletingName}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const doomed = deleting;
            const wasAccepted = doomed.accepted;
            const result = unlinkLink(doomed.id, memberId);
            setPendingDelete(null);
            setSelectedId(confirmed.length <= 1 ? startDraft(memberId) : null);
            if (!doomed.partnerId) return;
            setToast({
              message: deletingName ? `Verknüpfung mit ${deletingName} aufgelöst.` : "Verknüpfung aufgelöst.",
              undo: () => {
                if (result.mode === "removed" && result.link) restoreLink(result.link);
                else if (result.mode === "unaccepted" && wasAccepted) acceptLink(doomed.id, memberId);
                setSelectedId(doomed.id);
                setToast(null);
              },
            });
          }}
        />
      ) : null}
    </>
  );
}

const SONSTIGES_NOTE = "Notiz zur sonstigen Verknüpfung";

/**
 * Verknüpfung: Sonstiges (Figma 22715:142102) – Privatperson and Unternehmen alike. Only companies can be picked;
 * the Notiz is mandatory. Links show on both files (bidirectional) and either side can edit or dissolve them.
 */
function SonstigesTab({ partyId }: { partyId: string }) {
  const { openPartnerBeside } = useWorkflow();
  const store = useSonstigeLinks();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const mine = linksFor(store.links, partyId);
  const complete = mine.filter(isComplete);
  const open = mine.filter((link) => !isComplete(link) && link.ownerId === partyId);
  const editing = mine.find((link) => link.id === selectedId) ?? open[0] ?? complete[0] ?? null;
  const partnerId = editing ? otherSide(editing, partyId) : null;
  const linked = new Set(mine.map((link) => otherSide(link, partyId)).filter((id): id is string => Boolean(id)));
  // Nur Firmen: the directory minus this file and companies already linked here.
  const options = COMPANY_DIRECTORY.filter(
    (company) => company.id !== partyId && (!linked.has(company.id) || company.id === partnerId),
  ).map((company) => ({ name: company.name, detail: companyAddressLine(company), icon: a.companyBlank }));
  // Notiz is Pflicht: flagged once a company is picked.
  const noteMissing = Boolean(editing && partnerId && !editing.note.trim());
  const deleting = pendingDelete ? mine.find((link) => link.id === pendingDelete) ?? null : null;
  const deletingName = deleting ? partyName(otherSide(deleting, partyId) ?? "") : "";

  useEffect(() => {
    if (mine.length === 0) setSelectedId(store.startDraft(partyId));
  }, [mine.length, partyId, store]);

  function pick(name: string) {
    const id = editing?.id ?? store.startDraft(partyId);
    if (!editing) setSelectedId(id);
    const company = COMPANY_DIRECTORY.find((entry) => entry.name === name);
    // A typed name that is not in Wino yet becomes a new company.
    store.setPartner(id, company?.id ?? rememberParty(name, "company"));
  }

  return (
    <>
      <section className="vk-form-card">
        <div className="block">
          <span className="field-label">Partner</span>
          <PartnerSearch
            key={editing?.id ?? "none"}
            value={partnerId ? partyName(partnerId) : ""}
            options={options}
            placeholder="Firma suchen"
            icon={a.companyBlank}
            onChange={pick}
          />
        </div>
        <Field label={SONSTIGES_NOTE} required>
          <textarea
            className={noteMissing ? "textarea invalid" : "textarea"}
            aria-required="true"
            aria-invalid={noteMissing}
            placeholder="z.B. Hausverwaltung der Liegenschaft"
            value={editing?.note ?? ""}
            onChange={(event) => {
              const id = editing?.id ?? store.startDraft(partyId);
              if (!editing) setSelectedId(id);
              store.setNote(id, event.target.value);
            }}
          />
        </Field>
        {noteMissing ? <p className="field-error">Bitte eine Notiz angeben – bei Sonstiges ist sie Pflicht.</p> : null}
      </section>

      <ListPanel title="Verknüpfung: Sonstiges" onAdd={() => setSelectedId(store.startDraft(partyId))}>
        {mine.map((link) => {
          const other = otherSide(link, partyId);
          const done = isComplete(link);
          const saved = done && Boolean(link.published);
          return (
            <MemberCard
              key={link.id}
              caption={other ? partyName(other) : "Nicht definiert"}
              chip={other ? partyChip(other) : undefined}
              chipClass={other ? partyChipClass(other) : undefined}
              name={other ? partyName(other) : "-"}
              meta={other ? partyMeta(other) : undefined}
              note={link.note.trim() ? { label: SONSTIGES_NOTE, text: link.note } : undefined}
              glyph={other && partyKindOf(other) === "person" ? a.clientBlank : a.companyBlank}
              draft={!saved}
              selected={editing?.id === link.id}
              onSelect={() => setSelectedId(link.id)}
              onOpen={other && isFilePartner(other) ? () => openPartnerBeside(other as FamilyMemberId) : undefined}
              menuItems={
                done
                  ? [
                      { label: "Editieren", icon: a.menuEdit, onSelect: () => setSelectedId(link.id) },
                      { label: "Verknüpfung auflösen", icon: a.menuUnlink, danger: true, onSelect: () => setPendingDelete(link.id) },
                    ]
                  : undefined
              }
            />
          );
        })}
      </ListPanel>

      {toast ? (
        <Snackbar message={toast.message} tone={toast.tone} onUndo={toast.undo} onClose={() => setToast(null)} />
      ) : null}
      {deleting ? (
        <DeleteCard
          title="Verknüpfung"
          action="auflösen"
          name={deletingName}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const removed = store.remove(deleting.id);
            setPendingDelete(null);
            setSelectedId(null);
            setToast({
              message: deletingName ? `Verknüpfung mit ${deletingName} aufgelöst.` : "Verknüpfung aufgelöst.",
              undo: () => {
                if (removed) store.restore(removed);
                setSelectedId(deleting.id);
                setToast(null);
              },
            });
          }}
        />
      ) : null}
    </>
  );
}

function konzernCaption(id: string, isKonzern: boolean) {
  return isKonzern ? `Konzern: ${partyName(id)}` : partyName(id);
}

function KonzernTab({
  partyId,
  kind,
}: {
  partyId: string;
  kind: PartyKind;
}) {
  const { openPartnerBeside, openKonzernHub } = useWorkflow();
  const store = useKonzernLinks();
  const companyGroups = useCompanyGroups();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [pendingDissolve, setPendingDissolve] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const group = store.groupOf(partyId, kind);
  const inGroup = Boolean(group?.konzernId);
  const members = group ? groupMembers(store.groups, store.links, group) : [];
  const suggestions = [...store.suggestionsFor(partyId, kind)].sort((left, right) => {
    if (left.ownerKind !== right.ownerKind) return left.ownerKind === "company" ? -1 : 1;
    return partyName(left.ownerId).localeCompare(partyName(right.ownerId));
  });
  const unpublished = store.links.filter(
    (link) => link.ownerId === partyId && link.ownerKind === kind && !isPublished(link),
  );
  const draft = unpublished.find((link) => link.targetId === null) ?? unpublished[0] ?? null;
  const personView = kind === "person";
  const holdingId = group?.konzernId ?? null;
  const holdingName = holdingId ? partyName(holdingId) : "";
  const viewerName = partyName(partyId);
  const isChef = holdingId === partyId;
  const canAddMember = inGroup || !personView;

  const effectiveId = selectedId ?? draft?.id ?? (holdingId ? `mem-${holdingId}` : null);
  const addingDraft = Boolean(draft && effectiveId === draft.id);
  const selectedMemberId = effectiveId?.startsWith("mem-")
    ? effectiveId.slice(4)
    : addingDraft
      ? draft?.targetId ?? null
      : store.links.find((link) => link.id === effectiveId)?.targetId ?? holdingId;
  const editing =
    addingDraft
      ? draft
      : store.links.find(
          (link) =>
            link.id === effectiveId ||
            (group &&
              link.groupId === group.id &&
              isPublished(link) &&
              link.targetId === selectedMemberId),
        ) ?? draft;
  const editingTarget = selectedMemberId ?? editing?.targetId ?? null;
  const editingIsKonzern = Boolean(!addingDraft && editingTarget && holdingId === editingTarget);
  const editingMember = addingDraft || Boolean(inGroup && editingTarget && editingTarget !== holdingId);
  const showToggle = !personView && !addingDraft && (!editingTarget || partyKindOf(editingTarget) === "company");

  const linkedIds = new Set([partyId, ...members.map((member) => member.id)]);
  const konzernIds = new Set(
    [
      ...companyGroups.groups.map((entry) => entry.konzernId),
      ...store.groups.filter(isEstablishedGroup).map((entry) => entry.konzernId),
    ].filter((id): id is string => Boolean(id)),
  );
  const companyOptions = COMPANY_DIRECTORY.filter((company) => {
    if (personView && !inGroup) return konzernIds.has(company.id);
    if (personView && !editingMember) return konzernIds.has(company.id);
    if (linkedIds.has(company.id) && company.id !== editingTarget) return false;
    return true;
  }).map((company) => ({
    name: company.name,
    detail: companyAddressLine(company),
    icon: a.companyBlank,
  }));
  // Companies created in Partner anlegen are Wino files but not in the company directory: offer them too.
  const files = allPartnerFiles();
  const directoryNames = new Set(COMPANY_DIRECTORY.map((company) => company.name));
  const fileCompanies = files.filter(
    (partner) =>
      partner.fileKind === "company" &&
      !directoryNames.has(partner.name) &&
      (!linkedIds.has(partner.id) || partner.id === editingTarget) &&
      (!personView || konzernIds.has(partner.id)) &&
      (!personView || inGroup || !editingMember),
  );
  companyOptions.push(
    ...fileCompanies.map((partner) => ({ name: partner.name, detail: partyAddressLine(partner.id), icon: a.companyBlank })),
  );
  const personOptions = files
    .filter((partner) => partner.fileKind !== "company" && (!linkedIds.has(partner.id) || partner.id === editingTarget))
    .map((partner) => ({
      name: partner.name,
      detail: [partner.born, partyAddressLine(partner.id)].filter(Boolean).join(" · "),
      icon: a.personSmall,
    }));
  const searchOptions =
    personView && !editingMember ? companyOptions : [...companyOptions, ...personOptions];

  function pickPartner(name: string) {
    const id = editing?.id ?? store.startDraft(partyId, kind);
    if (!editing || editing.id !== id) setSelectedId(id);
    const company =
      COMPANY_DIRECTORY.find((entry) => entry.name === name) ??
      files.find((entry) => entry.fileKind === "company" && entry.name === name);
    const person = files.find((entry) => entry.fileKind !== "company" && entry.name === name)?.id as FamilyMemberId | undefined;
    if (company) {
      if (personView && !inGroup && !konzernIds.has(company.id)) return;
      if (personView && editingIsKonzern && company.id !== holdingId) {
        setToast({
          message: "Eine Privatperson kann nur einem Konzern angehören.",
          tone: "warn",
          undo: () => setToast(null),
        });
        return;
      }
      store.setTarget(id, company.id, "company", kind === "company" && (!holdingId || editingIsKonzern));
      if (inGroup) setSelectedId(`mem-${company.id}`);
    } else if (person) {
      if (personView && !inGroup) return;
      store.setTarget(id, person, "person");
      if (inGroup) setSelectedId(`mem-${person}`);
    } else {
      if (personView && !inGroup) return;
      const createdKind: PartyKind = !holdingId ? "company" : "person";
      const createdId = rememberParty(name, createdKind);
      store.setTarget(
        id,
        createdId,
        createdKind,
        createdKind === "company" && kind === "company" && !holdingId,
      );
      if (inGroup) setSelectedId(`mem-${createdId}`);
    }
  }

  function toggleKonzern() {
    if (!editingTarget || partyKindOf(editingTarget) !== "company") return;
    if (editingIsKonzern) {
      setToast({
        message: "Definiere zuerst ein anderes Unternehmen als Konzern um diesen Konzern zu deselektieren.",
        tone: "warn",
        undo: () => setToast(null),
      });
      return;
    }
    store.setKonzern(editingTarget);
  }

  useEffect(() => {
    if (!draft && !inGroup) {
      setSelectedId(store.startDraft(partyId, kind));
    }
  }, [draft, inGroup, kind, partyId, store]);

  const emptyCaption = kind === "company" ? "Kein Konzern ausgewählt" : "Keine Verknüpfung vorhanden";
  const searchValue = editingTarget ? partyName(editingTarget) : "";
  const searchPlaceholder = personView && !editingMember ? "Konzern auswählen" : "Partner suchen";
  const unlinkingName = pendingDelete ? partyName(pendingDelete) : "";

  return (
    <>
      <section className="vk-form-card">
        <div className="block">
          <span className="field-label">{personView && !editingMember ? "Konzern" : "Partner"}</span>
          <PartnerSearch
            key={editingTarget ?? editing?.id ?? "none"}
            value={searchValue}
            options={searchOptions}
            placeholder={searchPlaceholder}
            icon={
              editingTarget
                ? partyKindOf(editingTarget) === "company"
                  ? a.companyBlank
                  : a.personSmall
                : personView && !editingMember
                  ? a.companyBlank
                  : a.personSmall
            }
            allowCreate={canAddMember}
            onChange={pickPartner}
          />
        </div>
        {showToggle ? (
          <Toggle on={Boolean(editingIsKonzern || (!editingTarget && !group?.konzernId))} onToggle={toggleKonzern} />
        ) : null}
      </section>

      <ListPanel
        title="Verknüpfung: Konzern"
        onAdd={canAddMember ? () => setSelectedId(store.startDraft(partyId, kind)) : undefined}
        suggestionCount={personView ? 0 : suggestions.length}
        suggestionsOpen={showSuggestions}
        onToggleSuggestions={() => setShowSuggestions((open) => !open)}
      >
        {inGroup && holdingId ? (
          <>
            <p className="vk-belong">
              {isChef ? `${viewerName} ist Konzern:` : `${viewerName} gehört zu Konzern:`}
            </p>
            <MemberCard
              caption={`Konzern: ${holdingName}`}
              captionIcon={a.ksGroupCompanies}
              name={holdingName}
              glyph={a.ksGroupCompanies}
              selected={editingTarget === holdingId && !draft}
              onSelect={() => setSelectedId(`mem-${holdingId}`)}
              onOpen={() => openKonzernHub(holdingId)}
              menuItems={[
                {
                  label: "Konzern komplett auflösen",
                  icon: a.menuUnlink,
                  danger: true,
                  onSelect: () => setPendingDissolve(true),
                },
              ]}
            />
            <p className="vk-belong">Mitglieder von Konzern {holdingName} sind:</p>
            {members.map((member) => {
              const isKonzern = member.id === holdingId;
              return (
                <MemberCard
                  key={member.id}
                  caption={konzernCaption(member.id, isKonzern)}
                  captionIcon={isKonzern ? a.ksGroupCompanies : undefined}
                  chip={partyChip(member.id)}
                  chipClass={partyChipClass(member.id)}
                  name={partyName(member.id)}
                  meta={partyMeta(member.id)}
                  honorar={partyHonorarLine(member.id, holdingName)}
                  glyph={member.kind === "company" ? a.companyBlank : a.clientBlank}
                  selected={effectiveId === `mem-${member.id}`}
                  onSelect={() => setSelectedId(`mem-${member.id}`)}
                  onOpen={
                    isKonzern
                      ? () => openKonzernHub(member.id)
                      : isFilePartner(member.id)
                        ? () => openPartnerBeside(member.id as FamilyMemberId)
                        : undefined
                  }
                  menuItems={[
                    { label: "Editieren", icon: a.menuEdit, onSelect: () => setSelectedId(`mem-${member.id}`) },
                    {
                      label: "Verknüpfung auflösen",
                      icon: a.menuUnlink,
                      danger: true,
                      onSelect: () => setPendingDelete(member.id),
                    },
                  ]}
                />
              );
            })}
          </>
        ) : null}
        {unpublished.map((link) => {
          const id = link.targetId;
          return (
            <MemberCard
              key={link.id}
              caption={id ? partyName(id) : emptyCaption}
              chip={id ? partyChip(id) : undefined}
              chipClass={id ? partyChipClass(id) : undefined}
              name={id ? partyName(id) : "-"}
              meta={id ? partyMeta(id) : "-"}
              honorar={id && holdingName ? partyHonorarLine(id, holdingName) : undefined}
              glyph={link.targetKind === "company" || kind === "company" ? a.companyBlank : a.clientBlank}
              draft
              selected={effectiveId === link.id}
              onSelect={() => setSelectedId(link.id)}
            />
          );
        })}
        {!inGroup && !draft ? (
          <MemberCard
            caption={emptyCaption}
            name="-"
            glyph={kind === "company" ? a.companyBlank : a.clientBlank}
            empty
            selected
            onSelect={() => setSelectedId(store.startDraft(partyId, kind))}
          />
        ) : null}
      </ListPanel>
      {showSuggestions && !personView ? (
        <SuggestionsOverlay count={suggestions.length} kind="Konzern" onClose={() => setShowSuggestions(false)}>
          {suggestions.map((link) => {
            const groupKonzern = store.groups.find((entry) => entry.id === link.groupId)?.konzernId;
            const sourceId = suggestionDisplayId(link, groupKonzern, partyId);
            return (
              <SuggestionCard
                key={link.id}
                lead={suggestionLead(link, sourceId, partyId)}
                caption={partyName(sourceId)}
                chip={partyKindOf(sourceId) === "person" ? partyChip(sourceId) : undefined}
                chipClass={partyKindOf(sourceId) === "person" ? partyChipClass(sourceId) : undefined}
                name={partyName(sourceId)}
                meta={partyMeta(sourceId)}
                glyph={partyKindOf(sourceId) === "company" ? a.companyBlank : a.clientBlank}
                onOpen={isFilePartner(sourceId) ? () => openPartnerBeside(sourceId) : undefined}
                onAccept={() => {
                  store.accept(link.id);
                  setShowSuggestions(false);
                  setToast({ message: "Verknüpfung bestätigt." });
                }}
                onDecline={() => {
                  store.decline(link.id);
                  if (suggestions.length <= 1) setShowSuggestions(false);
                }}
              />
            );
          })}
        </SuggestionsOverlay>
      ) : null}

      {toast ? (
        <Snackbar message={toast.message} tone={toast.tone} onUndo={toast.undo} onClose={() => setToast(null)} />
      ) : null}
      {pendingDissolve && holdingId ? (
        <DeleteCard
          title="Konzern"
          action="auflösen"
          name={holdingName}
          message={`Der gesamte Konzern${holdingName ? ` ${holdingName}` : ""} wird aufgelöst. Alle Mitgliedschaften gehen verloren.`}
          warning={honorarWarningFor(members.map((member) => member.id), holdingName)}
          onCancel={() => setPendingDissolve(false)}
          onConfirm={() => {
            if (!group) {
              setPendingDissolve(false);
              return;
            }
            const result = store.dissolve(group.id);
            setPendingDissolve(false);
            setSelectedId(null);
            setToast({
              message: holdingName ? `Konzern ${holdingName} aufgelöst.` : "Konzern aufgelöst.",
              undo: () => {
                if (result.group) store.restoreDissolved(result.group, result.links);
                setToast(null);
              },
            });
          }}
        />
      ) : null}
      {pendingDelete ? (
        <DeleteCard
          title="Verknüpfung"
          action="auflösen"
          name={unlinkingName}
          warning={honorarWarningFor([pendingDelete], holdingName)}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const memberId = pendingDelete;
            if (group && memberId === group.konzernId) {
              setPendingDelete(null);
              setToast({
                message: "Definiere zuerst ein anderes Unternehmen als Konzern um diesen Konzern aufzulösen.",
                tone: "warn",
                undo: () => setToast(null),
              });
              return;
            }
            const result = group
              ? store.removeMember(group.id, memberId)
              : { ...store.leave(partyId, kind), blocked: undefined };
            setPendingDelete(null);
            if (result.blocked === "konzernchef") {
              setToast({
                message: "Definiere zuerst ein anderes Unternehmen als Konzern um diesen Konzern aufzulösen.",
                tone: "warn",
                undo: () => setToast(null),
              });
              return;
            }
            setToast({
              message: unlinkingName ? `Verknüpfung mit ${unlinkingName} aufgelöst.` : "Verknüpfung aufgelöst.",
              undo: () => {
                for (const link of result.removed) store.restore(link);
                setToast(null);
              },
            });
          }}
        />
      ) : null}
    </>
  );
}

function suggestionDisplayId(link: KonzernLink, konzernId: string | null | undefined, viewerId: string) {
  if (link.ownerKind === "company") {
    if (konzernId && konzernId !== viewerId) return konzernId;
    return link.ownerId === viewerId ? (link.targetId ?? link.ownerId) : link.ownerId;
  }
  return link.ownerId === viewerId ? (link.targetId ?? link.ownerId) : link.ownerId;
}

function SuggestionsOverlay({
  count,
  kind,
  onClose,
  children,
}: {
  count: number;
  kind: "Familie" | "Konzern";
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="vk-suggest-overlay" role="dialog" aria-label="Vorschläge">
      <button type="button" className="vk-suggest-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="vk-suggest-modal">
        <header className="vk-suggest-head">
          <span className="vk-suggest-head-spacer" />
          <span className="vk-suggest-head-title">
            <Icon src={a.vkSparkle} size={16} />
            Vorschläge
          </span>
          <button type="button" className="vk-suggest-close" aria-label="Schließen" onClick={onClose}>
            <img src={a.iconCloseDark} alt="" width={12} height={12} />
          </button>
        </header>
        <div className="vk-suggest-body">
          <div className="vk-suggest-lead">
            <span className="vk-suggest-lead-icon">
              <Icon src={a.vkSparkle} size={24} />
            </span>
            <span>
              <strong>
                {count} Vorschläge
              </strong>
              <small>{kind}</small>
            </span>
          </div>
          <div className="vk-suggest-cards">{children}</div>
        </div>
      </div>
    </div>
  );
}

function ListPanel({
  title,
  onAdd,
  suggestionCount = 0,
  suggestionsOpen = false,
  onToggleSuggestions,
  children,
}: {
  title: string;
  onAdd?: () => void;
  suggestionCount?: number;
  suggestionsOpen?: boolean;
  onToggleSuggestions?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="vk-panel">
      <header className="vk-panel-head">
        <span>
          <Icon src={a.verknuepfung} size={22} />
          {title}
        </span>
        {onAdd ? (
          <button type="button" className="btn-primary vk-add-btn" onClick={onAdd}>
            + Hinzufügen
          </button>
        ) : null}
      </header>
      <div className="vk-now-row">
        <p className="vk-caption">Aktuell in Wino</p>
        {suggestionCount > 0 ? (
          <button
            type="button"
            className={suggestionsOpen ? "vk-suggest-pill open" : "vk-suggest-pill"}
            onClick={onToggleSuggestions}
          >
            <Icon src={a.vkSparkle} size={18} />
            {suggestionCount} Vorschläge vorhanden
          </button>
        ) : null}
      </div>
      <div className="vk-list">{children}</div>
    </section>
  );
}

/**
 * Stammdaten-workflow Verknüpfung: Familie + Konzern + Sonstiges for Privatpersonen, Konzern + Sonstiges for
 * companies. Familie/Konzern cross-file links land as Vorschläge on the other side; Sonstiges shows on both directly.
 */
export function VerknuepfungPanel({
  memberId,
  initialId = null,
}: {
  memberId: FamilyMemberId;
  initialId?: string | null;
}) {
  const isCompany = getPartner(memberId).fileKind === "company";
  const { links: konzernLinks, groups: konzernGroups } = useKonzernLinks();
  const { links } = useFamilyLinks();
  const familyCount = confirmedLinksFor(links, memberId).length;
  const konzernCount = konzernTabCount(konzernLinks, memberId, isCompany ? "company" : "person", konzernGroups);
  const { links: sonstige } = useSonstigeLinks();
  const sonstigesCount = linksFor(sonstige, memberId).filter(isComplete).length;
  // Unternehmen: Konzern + Sonstiges (no Familie); Privatperson: Familie, Konzern, Sonstiges.
  const [tab, setTab] = useState<Tab>(isCompany ? "konzern" : "familie");

  return (
    <div className="vk-grid">
      <div className="vk-tabs">
        {isCompany ? null : (
          <button type="button" className={tab === "familie" ? "active" : undefined} onClick={() => setTab("familie")}>
            Familie ({familyCount})
          </button>
        )}
        <button type="button" className={tab === "konzern" ? "active" : undefined} onClick={() => setTab("konzern")}>
          Konzern{konzernCount ? ` (${konzernCount})` : ""}
        </button>
        <button type="button" className={tab === "sonstiges" ? "active" : undefined} onClick={() => setTab("sonstiges")}>
          Sonstiges ({sonstigesCount})
        </button>
      </div>
      {tab === "sonstiges" ? (
        <SonstigesTab partyId={memberId} />
      ) : tab === "konzern" || isCompany ? (
        <KonzernTab partyId={memberId} kind={isCompany ? "company" : "person"} />
      ) : (
        <FamilyTab memberId={memberId} initialId={initialId} />
      )}
    </div>
  );
}
