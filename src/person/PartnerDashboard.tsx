import { useState } from "react";
import * as a from "../assets/index";
import { Icon } from "../ui";
import { useWorkflow } from "../workflow";
import { partyChip, partyName, useKonzernLinks, type PartyKind } from "./konzernLinks";
import { getPartner, partnerKind } from "./partners";
import { liveDashboardData, liveFileIdentity, STAMMDATEN_AREAS, type Card, type StammdatenAreaId } from "./stammdaten";
import { ProzessPlausiCard, Ueberblick, WorkflowsCard } from "./PartnerDashboardCards";

const PLAUSI_AREAS: StammdatenAreaId[] = ["personendaten", "wirtschaftsdaten", "kontakte", "adressen", "bankverbindungen", "verknuepfung"];

/** Team Winter: the people at Makler Winter who look after this partner. */
const TEAM = [
  { name: "Sophie Bennett", role: "Kundenberatung", icon: a.suitcaseWork, photo: a.empJasmin },
  { name: "Ella Thompson", role: "KFZ Versicherungen", icon: a.car, photo: a.partnerBella },
  { name: "Jonathan Johnson", role: "Sachversicherungen", icon: a.house, photo: a.empAlexander },
  { name: "Chloe Anderson", role: "Personenversicher.", icon: a.personSmall, photo: a.empChristine },
];

/** Systemdaten on the back of the profile card (Figma annotation). */
function systemRows(company: boolean, partnerType: string, advisor: string) {
  return [
    {
      title: "Allgemein",
      rows: [
        ["Personentyp", company ? "Unternehmen" : "Privatperson"],
        ["Partnertyp", partnerType],
      ],
    },
    {
      title: "Interne Zuordnung",
      rows: [
        ["Mandat", "Makler Winter"],
        ["Vermittler", "Winter"],
        ["Kundenberater", advisor],
        ["Fachabteilung KFZ", "kfz@makler-w1nter.demo"],
        ["Fachabteilung SACH", "Herbert Miller"],
        ["Fachabteilung HAFT", "Marianne Mittag"],
        ["Fachabteilung PERS", "person@makler-w1nter.demo"],
        ["Fachabteilung Schaden", "schaden@makler-w1nter.demo"],
      ],
    },
    {
      title: "Vertraulichkeit",
      rows: [
        ["Rollen die Zugriff haben", "Alle"],
        ["Personen die Zugriff haben", "Michael Sunderland, Omar Suttner, Julia Atkinson, Caroline Jackson"],
      ],
    },
  ];
}

type LinkRow = { id: string; tag?: string; name: string; relation?: string; company: boolean };

function linkRows(cards: Card[], withRelation: boolean): LinkRow[] {
  return cards.flatMap((card) => {
    const block = card.blocks?.find((entry) => entry.kind === "person");
    if (!block || block.kind !== "person") return [];
    return [
      {
        id: card.id,
        tag: block.tag,
        name: block.name,
        relation: withRelation && card.title && card.title !== "Nicht definiert" ? card.title : undefined,
        company: "party" in block && block.party === "company",
      },
    ];
  });
}

function EmptyBox({ title, lead, link, onLink }: { title: string; lead: string; link: string; onLink: () => void }) {
  return (
    <div className="pd-empty">
      <span className="pd-empty-art" aria-hidden>
        <Icon src={a.verknuepfung} size={40} />
      </span>
      <strong>{title}</strong>
      <p>
        {lead}{" "}
        <button type="button" className="hn-link" onClick={onLink}>
          {link}
        </button>{" "}
        werden.
      </p>
    </div>
  );
}

function LinkList({ rows, limit = 4 }: { rows: LinkRow[]; limit?: number }) {
  return (
    <ul className="pd-links">
      {rows.slice(0, limit).map((row) => (
        <li key={row.id}>
          <span className={row.company ? "pd-link-avatar company" : "pd-link-avatar"}>
            <img src={row.company ? a.companyBlank : a.clientBlank} alt="" width={28} height={28} />
          </span>
          <span className="pd-link-copy">
            {row.tag ? <span className="pd-chip">{row.tag}</span> : null}
            <span>
              <strong>{row.name}</strong>
              {row.relation ? ` (${row.relation})` : ""}
            </span>
          </span>
          <img className="pd-open" src={a.openTab} alt="" width={16} height={16} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Partner Dashboard (Figma Dashboard Privatperson / Unternehmen): profile card with Kontaktinfos and Verknüpfungen
 * (Konzern for companies), Überblick, Team Winter and two areas still in Bearbeitung.
 */
export function PartnerDashboard({
  familyCards,
  holdingName,
}: {
  familyCards: Card[];
  holdingName: string;
}) {
  const { filePartnerId, personName, displaySections, ashleyConverted, openStammdaten, openPersonModule } = useWorkflow();
  const file = getPartner(filePartnerId);
  const company = file.fileKind === "company";
  const identity = liveFileIdentity(displaySections);
  const data = liveDashboardData(displaySections);
  const [tab, setTab] = useState<"kontakt" | "links">("kontakt");
  const [linkTab, setLinkTab] = useState<"familie" | "konzern">(company ? "konzern" : "familie");
  const [flipped, setFlipped] = useState(false);

  const kindNow = partnerKind({ id: filePartnerId, kind: file.kind }, ashleyConverted);
  const interessent = kindNow === "interessent";
  const partnerType = interessent ? "Interessent" : kindNow === "kunde" ? "Kunde" : "Einfache Person";
  const fullName = company ? personName : [data.titelVor, personName, data.titelNach].filter(Boolean).join(" ");
  const born = identity.born ?? file.born;
  const [street, city] = identity.address ?? file.address ?? ["", ""];

  const contact = data.contact;
  const phones = contact?.phones.length ? contact.phones : identity.contacts.filter((c) => c.kind === "phone").map((c) => c.value);
  const mails = contact?.mails.length ? contact.mails : identity.contacts.filter((c) => c.kind === "mail").map((c) => c.value);
  const hasContact = phones.length > 0 || mails.length > 0;
  const contactLabel = company ? "Zentraler Kontakt" : "Kontaktdaten von";
  const contactName = company
    ? [contact?.name || personName, contact?.role ? `(${contact.role})` : ""].filter(Boolean).join(" ")
    : personName;

  // Kontaktinfos: the first two contact cards as folders (Figma: Hauptkontakt - Office, Geschäftsführung).
  const withData = data.contacts.filter((c) => c.phones.length || c.mails.length);
  const folders = (withData.length ? withData : contact ? [{ id: "primary", kanal: false, name: contact.name, role: contact.role, title: "", phones, mails }] : [])
    .slice(0, 2)
    .map((c, i) => ({
      id: c.id,
      label: c.kanal ? `${i === 0 ? "Hauptkontakt - " : ""}${c.role || "Kanal"}` : i === 0 ? contactLabel : c.role || "Kontaktperson",
      name: c.kanal ? personName : i === 0 && !c.name ? contactName : c.name || personName,
      phones: c.phones.length ? c.phones : i === 0 ? phones : [],
      mails: c.mails.length ? c.mails : i === 0 ? mails : [],
    }));
  const moreContacts = Math.max(0, data.contacts.length - folders.length);

  const familyRows = linkRows(familyCards, true);
  // Konzern: the holding this partner belongs to, and the other members of that Konzern (each once).
  const konzern = useKonzernLinks();
  const kind: PartyKind = company ? "company" : "person";
  const group = konzern.groupOf(filePartnerId, kind);
  const holdingId = group?.konzernId ?? null;
  const memberKinds = new Map<string, PartyKind>();
  if (group) {
    for (const link of konzern.links) {
      if (link.groupId !== group.id || !link.accepted) continue;
      memberKinds.set(link.ownerId, link.ownerKind);
      if (link.targetId && link.targetKind) memberKinds.set(link.targetId, link.targetKind);
    }
  }
  const isHolding = holdingId === filePartnerId;
  const holdingRow: LinkRow | undefined = holdingId && !isHolding
    ? { id: `holding-${holdingId}`, name: partyName(holdingId), company: true }
    : undefined;
  const memberRows: LinkRow[] = [...memberKinds.entries()]
    .filter(([id]) => id !== holdingId && id !== filePartnerId)
    .map(([id, partyKind]) => ({ id, tag: partyChip(id), name: partyName(id), company: partyKind === "company" }));
  const konzernCount = (holdingRow ? 1 : 0) + memberRows.length;
  const memberLimit = holdingRow ? 2 : 4;
  const linkTotal = (company ? 0 : familyRows.length) + konzernCount;
  // "+N weitere" counts what the open tab cuts off.
  const hiddenLinks =
    !company && linkTab === "familie" ? familyRows.length - 4 : memberRows.length - memberLimit;

  // Plausibilitätscheck: one entry per data area of this file, as in the Stammdaten (open ones first on the card).
  const plausi = PLAUSI_AREAS.flatMap((id) => {
    const section = displaySections.find((entry) => entry.id === id);
    if (!section) return [];
    const meta = STAMMDATEN_AREAS.find((entry) => entry.id === id)!;
    const done = id === "verknuepfung" ? linkTotal > 0 : section.cards.some((card) => !card.empty);
    return [{ id, label: meta.label.replace("\n", " "), icon: meta.icon, done }];
  });

  return (
    <div className="pd-page">
      <section className={flipped ? "pd-card pd-profile flipped" : "pd-card pd-profile"}>
        <button
          type="button"
          className="pd-kebab"
          aria-label={flipped ? "Zurück zum Profil" : "Systemdaten anzeigen"}
          aria-pressed={flipped}
          onClick={() => setFlipped((current) => !current)}
        >
          <Icon src={a.contextMenu} size={20} />
        </button>

        {flipped ? (
          <div className="pd-system">
            <h2>Systemdaten</h2>
            {systemRows(company, partnerType, "Julia Atkinson").map((group) => (
              <div className="pd-system-group" key={group.title}>
                <small>{group.title}</small>
                <dl>
                  {group.rows.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="pd-identity">
              <h1 title={fullName}>{fullName}</h1>
              {!company && data.rufname ? <p className="pd-vulgo">Vulgo: {data.rufname}</p> : null}
              <span className={`pd-chip type-${partnerType === "Kunde" ? "kunde" : partnerType === "Interessent" ? "interessent" : "einfach"}`}>
                {partnerType}
              </span>
              {/* Figma 14997:193631: dark disc in two thin rings, white glyph, Winter badge for a Kunde. */}
              <span className="pd-avatar pd-avatar-dark">
                <img className="pd-avatar-rings" src={a.pdAvatarRings} alt="" />
                <img src={a.pdAvatarDisc} alt="" />
                <img className="glyph" src={company ? a.companyBlank : a.clientBlank} alt="" />
                {kindNow === "kunde" ? <img className="pd-avatar-badge" src={a.pdAvatarWinter} alt="Kunde" /> : null}
              </span>
              <p className="pd-meta">
                {company ? (file.fn ? `FN ${file.fn}` : null) : born}
                {(company ? file.fn : born) ? <br /> : null}
                {street}
                {street && city ? <br /> : null}
                {city}
              </p>
              <div className="pd-tiles">
                <button type="button" className="pd-tile">
                  <Icon src={a.globe} size={22} />0 Portal
                </button>
                <button type="button" className="pd-tile">
                  <Icon src={a.notes} size={22} />0 Notizen
                </button>
                <button type="button" className="pd-tile">
                  <Icon src={a.folder} size={22} />
                  Dokumente
                </button>
              </div>
            </div>

            <div className="pd-switch-wrap">
              <div className="pd-switch" role="tablist">
                <button type="button" role="tab" aria-selected={tab === "kontakt"} className={tab === "kontakt" ? "active" : ""} onClick={() => setTab("kontakt")}>
                  Kontaktinfos
                </button>
                <button type="button" role="tab" aria-selected={tab === "links"} className={tab === "links" ? "active" : ""} onClick={() => setTab("links")}>
                  {company ? "Konzern" : "Verknüpfungen"}
                </button>
              </div>

              {tab === "kontakt" ? (
                hasContact ? (
                  <>
                    {folders.map((folder, i) => (
                      <div className="pd-folder" key={folder.id}>
                        <span className="pd-folder-tab">
                          <small>{folder.label}</small>
                          {folder.name}
                        </span>
                        <button type="button" className="pd-folder-note" aria-label="Notiz zum Kontakt" onClick={() => openStammdaten("kontakte")}>
                          <Icon src={a.comment} size={18} />
                        </button>
                        <div className="pd-folder-body">
                          {folder.phones.slice(0, 1).map((value) => (
                            <div className="pd-contact-row" key={`p-${value}`}>
                              <span className="pd-contact-icon">
                                <Icon src={a.phone} size={18} />
                              </span>
                              {company ? "Firma" : "Telefon"}
                              <strong>{value}</strong>
                            </div>
                          ))}
                          {folder.mails.slice(0, 1).map((value) => (
                            <div className="pd-contact-row" key={`m-${value}`}>
                              <span className="pd-contact-icon">
                                <Icon src={a.mail} size={18} />
                              </span>
                              {company ? "Firma" : "Mail"}
                              <strong>{value}</strong>
                            </div>
                          ))}
                          {i === 0 && contact?.note ? (
                            <div className="pd-note">
                              <small>Allgemeine Notiz zur Kontaktperson</small>
                              <p>{contact.note}</p>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                    {moreContacts > 0 ? (
                      <button type="button" className="hn-link pd-more" onClick={() => openStammdaten("kontakte")}>
                        +{moreContacts} weitere Kontakte
                      </button>
                    ) : null}
                  </>
                ) : (
                  <EmptyBox
                    title="Kontaktinfos erscheinen hier"
                    lead="Kontaktinfos können über den"
                    link="Stammdaten hinzugefügt"
                    onLink={() => openStammdaten("kontakte")}
                  />
                )
              ) : linkTotal === 0 ? (
                <EmptyBox
                  title={company ? "Konzern erscheint hier" : "Verknüpfungen erscheinen hier"}
                  lead={company ? "Ein Konzern kann über die" : "Verknüpfungen können über die"}
                  link="Stammdaten angelegt"
                  onLink={() => openStammdaten("verknuepfung")}
                />
              ) : (
                <div className="pd-folder">
                  {company ? null : (
                    <div className="pd-subtabs" role="tablist">
                      <button type="button" role="tab" aria-selected={linkTab === "familie"} className={linkTab === "familie" ? "active" : ""} onClick={() => setLinkTab("familie")}>
                        Familie <span className="pd-count">{familyRows.length}</span>
                      </button>
                      <button type="button" role="tab" aria-selected={linkTab === "konzern"} className={linkTab === "konzern" ? "active" : ""} onClick={() => setLinkTab("konzern")}>
                        Konzern <span className="pd-count">{konzernCount}</span>
                      </button>
                    </div>
                  )}
                  <div className="pd-folder-body">
                    {!company && linkTab === "familie" ? (
                      familyRows.length ? (
                        <LinkList rows={familyRows} />
                      ) : (
                        <p className="pd-quiet">Noch keine Familienverknüpfung angelegt.</p>
                      )
                    ) : konzernCount ? (
                      <>
                        {holdingRow ? (
                          <>
                            <small className="pd-group-label">{personName} gehört zu Konzern:</small>
                            <LinkList rows={[holdingRow]} limit={1} />
                          </>
                        ) : null}
                        {memberRows.length ? (
                          <>
                            <small className="pd-group-label">
                              Mitglieder von Konzern {holdingId ? partyName(holdingId) : holdingName}
                            </small>
                            <LinkList rows={memberRows} limit={memberLimit} />
                          </>
                        ) : null}
                      </>
                    ) : (
                      <p className="pd-quiet">Noch keine Konzernverknüpfung angelegt.</p>
                    )}
                  </div>
                </div>
              )}
              {tab === "links" && hiddenLinks > 0 ? (
                <button type="button" className="hn-link pd-more" onClick={() => openStammdaten("verknuepfung")}>
                  +{hiddenLinks} weitere Verknüpfungen
                </button>
              ) : null}
            </div>
          </>
        )}
      </section>

      <div className="pd-column">
        <Ueberblick
          partnerId={filePartnerId}
          company={company}
          kunde={kindNow === "kunde"}
          ashleyConverted={ashleyConverted}
          included={[...(holdingRow ? [holdingRow.name] : []), ...memberRows.map((r) => r.name), ...(company ? [] : familyRows.map((r) => r.name))]}
          onVertraege={() => openPersonModule("vertragsliste")}
        />

        <section className="pd-card pd-team-card">
          <header className="pd-card-head">
            <h2>Team Winter</h2>
            <Icon src={a.contextMenu} size={20} />
          </header>
          <ul className="pd-team">
            {TEAM.map((member) => (
              <li key={member.name}>
                <span className="pd-team-photo">
                  <img src={member.photo} alt="" width={40} height={40} />
                  <i className="pd-team-dot" aria-hidden />
                </span>
                <span className="pd-team-copy">
                  <strong>{member.name}</strong>
                  <small>
                    <Icon src={member.icon} size={18} />
                    {member.role}
                  </small>
                </span>
                <span className="pd-team-actions">
                  <button type="button" aria-label={`Mail an ${member.name}`}>
                    <Icon src={a.mail} size={18} />
                  </button>
                  <button type="button" aria-label={`Chat mit ${member.name}`}>
                    <Icon src={a.comment} size={18} />
                  </button>
                  <button type="button" aria-label={`${member.name} anrufen`}>
                    <Icon src={a.phone} size={18} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="pd-column">
        <ProzessPlausiCard
          partnerId={filePartnerId}
          company={company}
          plausi={plausi}
          onArea={(id) => openStammdaten(id)}
          onWorkflows={() => openPersonModule("workflows")}
          onProfil={() => openPersonModule("profil")}
        />
        <WorkflowsCard partnerId={filePartnerId} company={company} onWorkflows={() => openPersonModule("workflows")} />
      </div>
    </div>
  );
}
