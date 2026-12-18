import { useState } from "react";
import * as a from "../assets/index";
import { Icon } from "../ui";
import { DataCard } from "../person/cards";
import type { Card } from "../person/stammdaten";
import { StepFade, WaveStepper } from "../stepperOverflow";
import type { TeamMember } from "./hrmTeam";
import { MaBizCard, anstellungOf } from "./MitarbeiterProfil";
import { beschaeftigungOf, organigrammCard } from "./beschaeftigung";
import { useOrganigramm, zStatus, zuordnungenOf, type Zuordnung } from "./organigramm";
import { OrgForm, orgProblems, saveOrg } from "./BeschaeftigungWorkflow";
import { KompetenzenForm, saveKompetenzen } from "./KompetenzenEditor";
import { bioOf, defaultBio, isFemaleRole, kompetenzenOf } from "./kompetenzen";

export type OrgAreaId = "organigramm" | "ueber";

/** The two areas of the Organigramm workflow: each on its own, no order between them (not steps 1 and 2). */
export const ORG_AREAS: { id: OrgAreaId; label: string; icon: string }[] = [
  { id: "organigramm", label: "Organigramm", icon: a.mOvGroup },
  { id: "ueber", label: "Über mich & Kompetenzen", icon: a.moduleProfile },
];
export const isOrgArea = (target: string): target is OrgAreaId => ORG_AREAS.some((area) => area.id === target);

/**
 * Profil → Organigramm → Editieren: the Organigramm Workflow, built like the Inventar Workflow (wave tabs on top, the
 * business card, the form on the left, "Aktuell in Wino" on the right). Two independent areas: Organigramm (Abteilungen
 * with Von / Bis and Mitglied / Vorgesetzter / Leiter / Leiter Stv., more can be added) and Über mich & Kompetenzen.
 * Speichern saves both.
 */
export function OrganigrammWorkflow({
  person,
  area,
  onArea,
  onClose,
}: {
  person: TeamMember;
  area: OrgAreaId;
  onArea: (area: OrgAreaId) => void;
  onClose: () => void;
}) {
  const groups = useOrganigramm();
  const besch = beschaeftigungOf(person, anstellungOf(person));
  const [zs, setZs] = useState<Zuordnung[]>(() => zuordnungenOf(person.name, besch.eintritt));
  const fallback = defaultBio(person.name, person.role, person.abteilung, besch.eintritt.slice(-4), isFemaleRole(person.role));
  const [text, setText] = useState(() => bioOf(person.name, fallback));
  const [picked, setPicked] = useState<string[]>(() => kompetenzenOf(person.name, person.abteilung, person.role));
  const [saved, setSaved] = useState<string | null>(null);
  const current = ORG_AREAS.find((x) => x.id === area) ?? ORG_AREAS[0];

  // Mitglied in exactly one Abteilung today; Über mich or at least one Kompetenz.
  const done: Record<OrgAreaId, boolean> = {
    organigramm: zs.filter((z) => z.member && z.gruppe && zStatus(z) === "aktiv").length === 1,
    ueber: Boolean(text.trim()) || picked.length > 0,
  };

  const save = (close: boolean) => {
    // Overlapping memberships or a reversed Zeitraum: nothing is saved, the form shows why.
    if (orgProblems(zs).blocked) return;
    setZs(() => saveOrg(person, zs, groups));
    saveKompetenzen(person.name, text, fallback, picked);
    if (close) onClose();
    else setSaved("Entwurf gespeichert.");
  };

  const ueberCard: Card = {
    id: "org-wf-ueber",
    icon: a.moduleProfile,
    title: "Über mich & Kompetenzen",
    blocks: [
      { kind: "note", caption: "Über mich", text: text.trim() || "-" },
      { kind: "chips", caption: "Kompetenzen", items: picked },
    ],
  } as Card;
  const orgCards = zs.some((z) => z.gruppe) ? [organigrammCard(zs.filter((z) => z.gruppe), groups)] : [];
  const cards = area === "organigramm" ? orgCards : [ueberCard];

  return (
    <div className="content-shell ma-wf org-wf">
      <WaveStepper active={area} className="sw-stepper">
        {(overflow) =>
          ORG_AREAS.map((step, index) => (
            <button key={step.id} type="button" className={`step${area === step.id ? " active" : ""}`} onClick={() => onArea(step.id)}>
              <span className={`step-num${area === step.id ? " active" : ""}`}>
                <img src={area === step.id ? a.stepActive : a.stepDone} alt="" />
                <span className="sw-step-icon">
                  <Icon src={step.icon} size={16} />
                </span>
              </span>
              {overflow && index === ORG_AREAS.length - 1 ? <StepFade /> : null}
              <span className="step-label">{step.label}</span>
              {done[step.id] ? (
                <span className="badge done">
                  <Icon src={a.confirm} size={16} />
                  Fertig
                </span>
              ) : (
                <span className="badge">
                  <Icon src={a.onhold} size={16} />
                  Offen
                </span>
              )}
            </button>
          ))
        }
      </WaveStepper>

      <div className="sw-body">
        <div className="sw-strip">
          <MaBizCard person={person} />
        </div>

        <main className="sw-main">
          <div className="sw-forms">
            {area === "organigramm" ? (
              <OrgForm person={person} groups={groups} zs={zs} setZs={setZs} eintritt={besch.eintritt} />
            ) : (
              <form className="sw-form pa-card org-wf-ueber" onSubmit={(event) => event.preventDefault()}>
                <h2>Über mich & Kompetenzen</h2>
                <KompetenzenForm text={text} setText={setText} picked={picked} setPicked={setPicked} />
              </form>
            )}
          </div>

          <aside className={cards.length ? "sw-preview" : "sw-preview empty"}>
            <header className="sw-preview-head">
              <span>
                <Icon src={current.icon} size={22} />
                {current.label}
              </span>
            </header>
            {cards.length ? <p className="sw-now">Aktuell in Wino</p> : null}
            <div className="sw-cards">
              {cards.length ? (
                cards.map((card) => <DataCard key={card.id} card={card} full selected />)
              ) : (
                <DataCard card={{ id: "org-wf-leer", empty: { icon: current.icon, title: "Noch keine Abteilung zugeordnet", lead: "Du kannst", link: "links eine Zuordnung hinzufügen" } }} full />
              )}
            </div>
          </aside>
        </main>
      </div>

      <footer className="footer sw-footer">
        <div className="sw-footer-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          {saved ? <span className="ma-wf-saved">{saved}</span> : null}
          <button type="button" className="btn-secondary" onClick={() => save(false)}>
            Entwurf speichern
          </button>
          <button type="button" className="btn-primary" onClick={() => save(true)}>
            <Icon src={a.save} size={24} />
            Speichern
          </button>
        </div>
      </footer>
    </div>
  );
}
