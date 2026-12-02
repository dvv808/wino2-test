import * as a from "../assets/index";
import { isEmployee, member, slugOf } from "../manager/hrmTeam";
import { FILE_PARTNERS } from "./partners";
import type { Block, Card } from "./stammdaten";

/**
 * Systemdaten of a partner who is also an employee (e.g. Julia Atkinson, CPO): the Systemdaten card ends with
 * "Weitere Profile" – the person in the Verknüpfung card look (photo, Mitarbeiter chip, name, Geburtsdatum ·
 * Position · Abteilung, open icon → the Mitarbeiter profile as its own tab). Stammdaten and Stammdaten Workflow.
 */
export function employeeBlock(name: string): Block | null {
  const m = member(name);
  if (!m || !isEmployee(m)) return null;
  const born = Object.values(FILE_PARTNERS).find((p) => p.name === name)?.born;
  return {
    kind: "person",
    caption: "Weitere Profile",
    tag: "Mitarbeiter",
    name: m.name,
    sub: [born, `${m.role} · ${m.abteilung}`].filter(Boolean).join(" · "),
    photo: m.photo || undefined,
    mitarbeiter: slugOf(m.name),
  };
}

/** Other partner types of a person; static for now (no link, to be discussed): Julia Atkinson is also a Lieferant. */
const OTHER_TYPES: Record<string, string[]> = { "Julia Atkinson": ["Lieferant"] };
const TYPE_ICON: Record<string, string> = { Lieferant: a.delivery };

/** The Systemdaten card with the "Weitere Profile" blocks added at the end (unchanged for everyone else). */
export function withEmployeeProfile(card: Card, name: string): Card {
  if (card.empty) return card;
  const employee = employeeBlock(name);
  const born = Object.values(FILE_PARTNERS).find((p) => p.name === name)?.born ?? "";
  // Lieferant (Wino - Concepts 19554:20327): the delivery truck in the light disc, green chip.
  const others: Block[] = (OTHER_TYPES[name] ?? []).map((tag) => ({ kind: "person", tag, name, sub: born, icon: TYPE_ICON[tag], static: true }));
  const blocks = [...(employee ? [employee] : []), ...others].map((b, i) => (i === 0 ? { ...b, caption: "Weitere Profile" } : { ...b, divider: true })) as Block[];
  return blocks.length ? { ...card, blocks: [...(card.blocks ?? []), ...blocks] } : card;
}
