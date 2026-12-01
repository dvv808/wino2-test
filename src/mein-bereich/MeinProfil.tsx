import { useState } from "react";
import * as a from "../assets/index";
import { BeschaeftigungWorkflow } from "../manager/BeschaeftigungWorkflow";
import type { BeschAreaId } from "../manager/beschaeftigung";
import type { TeamMember } from "../manager/hrmTeam";
import { MitarbeiterInventarWorkflow } from "../manager/InventarWorkflow";
import type { InvAreaId } from "../manager/inventar";
import { MitarbeiterKoopWorkflow } from "../manager/KooperationWorkflow";
import type { KoopAreaId } from "../manager/kooperation";
import { MitarbeiterProfil, MitarbeiterStammdatenWorkflow, isBeschArea, isInvArea, isKoopArea, levelOf, type EditTarget, type ProfilLevel } from "../manager/MitarbeiterProfil";

/**
 * Mein Bereich → Profil: the user's own (Lucy Dallon, the prototype user) Mitarbeiter Profil – exactly the one of the
 * Mitarbeiter tab (Stammdaten with Wino Daten + Externe Quellen, Beschäftigungsverhältnis, Organigramm, Inventar &
 * Infrastruktur), without the Wino Berechtigungen level (Wino Zugang) and without Systemdaten. Editieren opens the
 * same workflows in place; Lucy is not part of the HRM team list, so she is described here.
 */
export const ME_MEMBER: TeamMember = {
  name: "Lucy Dallon",
  role: "Innendienst",
  photo: a.empLucy,
  abteilung: "Fachabteilung KFZ-Versicherungen",
  workflows: 0,
  urlaubAnspruch: 25,
  urlaubVerbraucht: 17,
  krank: 3,
  krankWoche: 0,
  krankVorwoche: 0,
  dv: 4,
  dvWoche: 0,
  dvVorwoche: 0,
  homeoffice: 310,
  soll: 1640,
  abschluss: true,
  fehler: 0,
  zeitkonto: 420,
  typ: "Mitarbeiter",
};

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

  if (editing && isKoopArea(editing)) return <MitarbeiterKoopWorkflow key={`me-${editing}`} person={person} area={editing} onClose={close} />;
  if (editing && isInvArea(editing)) return <MitarbeiterInventarWorkflow key="me-inv" person={person} area={editing} onArea={setEditing} onClose={close} />;
  if (editing && isBeschArea(editing)) return <BeschaeftigungWorkflow key="me-besch" person={person} area={editing} onArea={setEditing} onClose={close} />;
  if (editing)
    return (
      <MitarbeiterStammdatenWorkflow
        key="me-wf"
        own
        person={person}
        area={editing as Exclude<EditTarget, InvAreaId | KoopAreaId | BeschAreaId>}
        onArea={setEditing}
        onClose={close}
      />
    );
  return <MitarbeiterProfil key={`me-${level}-${version}`} own person={person} level={level} onEdit={edit} />;
}
