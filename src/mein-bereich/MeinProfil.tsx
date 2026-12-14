import { useState } from "react";
import { BeschaeftigungWorkflow, beschStartOf } from "../manager/BeschaeftigungWorkflow";
import type { BeschAreaId } from "../manager/beschaeftigung";
import { member, type TeamMember } from "../manager/hrmTeam";
import { MitarbeiterInventarWorkflow } from "../manager/InventarWorkflow";
import type { InvAreaId } from "../manager/inventar";
import { MitarbeiterKoopWorkflow } from "../manager/KooperationWorkflow";
import type { KoopAreaId } from "../manager/kooperation";
import { MitarbeiterProfil, MitarbeiterStammdatenWorkflow, isBeschArea, isInvArea, isKoopArea, levelOf, type EditTarget, type ProfilLevel } from "../manager/MitarbeiterProfil";

/**
 * Mein Bereich → Profil: the user's own (Julia Atkinson, the prototype user) Mitarbeiter Profil – exactly the one of the
 * Mitarbeiter tab (Stammdaten with Wino Daten + Externe Quellen, Beschäftigungsverhältnis, Organigramm, Inventar &
 * Infrastruktur), without the Wino Berechtigungen level (Wino Zugang) and without Systemdaten. Editieren opens the
 * same workflows in place.
 */
/** The logged-in user is Julia Atkinson (CPO, Geschäftsführung): her own team record. */
export const ME_MEMBER: TeamMember = member("Julia Atkinson")!;

export function MeinProfil() {
  const person = ME_MEMBER;
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [level, setLevel] = useState<ProfilLevel>("stammdaten");
  const [version, setVersion] = useState(0);
  const edit = (target: EditTarget | null) => {
    const next = target === "beschaeftigung" ? "dienstverhaeltnis" : target;
    if (next) setLevel(levelOf(next));
    setEditing(next);
  };
  const close = () => {
    setEditing(null);
    setVersion((v) => v + 1);
  };

  if (editing === "dienstvertrag") return <BeschaeftigungWorkflow key="me-besch" person={person} area={beschStartOf(person)} onStammdaten={setEditing} onClose={close} />;
  if (editing && isKoopArea(editing)) return <MitarbeiterKoopWorkflow key={`me-${editing}`} person={person} area={editing} onClose={close} />;
  if (editing && isInvArea(editing)) return <MitarbeiterInventarWorkflow key="me-inv" person={person} area={editing} onArea={setEditing} onClose={close} />;
  if (editing && isBeschArea(editing)) return <BeschaeftigungWorkflow key="me-besch" person={person} area={editing} onStammdaten={setEditing} onClose={close} />;
  if (editing)
    return (
      <MitarbeiterStammdatenWorkflow
        key="me-wf"
        own
        person={person}
        area={editing as Exclude<EditTarget, InvAreaId | KoopAreaId | BeschAreaId | "aufloesung" | "ueber">}
        onArea={setEditing}
        onClose={close}
      />
    );
  return <MitarbeiterProfil key={`me-${level}-${version}`} own person={person} level={level} onEdit={edit} />;
}
