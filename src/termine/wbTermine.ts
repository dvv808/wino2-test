import type { CalendarEntry } from "../home/calendar/calendarData";
import { member } from "../manager/hrmTeam";
import { taggeld } from "../manager/reisen";
import { angebotOf, teilnehmerOf, type Weiterbildung, type WbTermin } from "../manager/weiterbildung";
import type { Teilnehmer, Termin } from "./termine";

/**
 * A Weiterbildung Termin as a Termin, so it gets the same popover and the same Terminoberfläche (TerminView) as every
 * other Termin: Lerninhalte, Dokumentation, Datei-Upload, Teilnehmende (colleagues booked on the same Angebot) and the
 * Anbieter as extern.
 */
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export function terminOfWb(w: Weiterbildung, wt: WbTermin): Termin {
  const start = wt.ganztags ? 8 * 60 : mins(wt.von);
  const end = wt.ganztags ? 17 * 60 : mins(wt.bis);
  const entry: CalendarEntry = {
    id: `wb-${wt.id}`,
    calendar: "lucy",
    day: wt.day,
    start,
    end,
    kind: "weiterbildung",
    title: w.titel,
    ort: wt.ort,
    wbId: w.id,
    terminId: wt.id,
  };
  const angebot = angebotOf(w.angebot);
  const host = member(w.person);
  const others = teilnehmerOf(w.angebot, Number(w.day.slice(0, 4)))
    .filter((m) => m.name !== w.person)
    .slice(0, 4);
  const winter: Teilnehmer[] = [
    { name: w.person, photo: host?.photo, status: "zugesagt", host: true },
    ...others.map((m) => ({ name: m.name, photo: m.photo, status: "zugesagt" as const })),
  ];
  const extern: Teilnehmer[] = angebot ? [{ name: angebot.anbieter, status: "zugesagt" }] : [];
  const r = wt.reise;
  const reise = r
    ? {
        abfahrt: mins(r.abfahrt),
        abfahrtOrt: `Abfahrt ${r.abfahrtOrt === "Zu Hause" ? "zu Hause" : r.abfahrtOrt}`,
        ankunft: mins(r.ankunft),
        ankunftOrt: `Ankunft ${r.ankunftOrt === "Zu Hause" ? "zu Hause" : r.ankunftOrt}`,
        km: Math.max(4, Math.round(((mins(r.ankunft) - mins(r.abfahrt) - (end - start)) / 60) * 75)),
        minuten: mins(r.ankunft) - mins(r.abfahrt),
        diaeten: r.diaeten ? taggeld(mins(r.ankunft) - mins(r.abfahrt)) : 0,
        fahrzeug: r.fahrzeug ?? r.fahrzeugtyp,
      }
    : null;
  const nr = wt.id.replace(/[^a-z0-9]/gi, "").slice(-4).toLowerCase().padStart(4, "w");
  return {
    id: entry.id,
    entry,
    typ: "weiterbildung",
    title: w.titel,
    kunde: null,
    partnerId: null,
    online: !wt.ort || /online|webinar/i.test(wt.ort),
    ort: wt.ort || null,
    teams: null,
    nummer: `#T${nr}`,
    winter,
    extern,
    erstelltVon: w.person,
    zugewiesenVon: w.person,
    reise,
    workflow: null,
  };
}

/** Every Termin of the Weiterbildung, by day (the switcher in the Terminoberfläche). */
export const wbSeries = (w: Weiterbildung) =>
  [...w.termine].sort((x, y) => (x.day + x.von).localeCompare(y.day + y.von)).map((wt) => terminOfWb(w, wt));
