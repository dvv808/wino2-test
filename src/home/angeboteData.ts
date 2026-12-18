import allianz from "../assets/insurers/allianz.svg";
import donau from "../assets/insurers/donau.svg";
import generali from "../assets/insurers/generali.svg";
import grawe from "../assets/insurers/grawe.svg";
import ooe from "../assets/insurers/ooe.svg";
import wiener from "../assets/insurers/wiener.svg";
import { isInactive, kundenRows, type Kunde } from "./kundenData";

/**
 * Offers of Home → Bestand → Angebote (Figma Wino 8534:80816): made up per customer of Bestand → Kunden (0–2 each,
 * stable), so the Versicherungsnehmer is a real Wino file. An offer goes to one or more Versicherer; the
 * Angebotsworkflow runs through numbered steps (Schritt x/y) (Offen) or is Abgelehnt; a vorläufige Deckung can already be in place.
 */

export type AngebotStatus = "Offen" | "Abgelehnt";

export type Insurer = { name: string; logo: string };

export type Angebot = {
  key: string;
  versicherer: Insurer[];
  sparte: string;
  von: string;
  bis: string;
  status: AngebotStatus;
  schritt: number;
  schritte: number;
  schrittLabel: string;
  seit: string;
  /** The step has been waiting longer than two weeks (yellow clock). */
  wartet: boolean;
  deckung: string;
  kunde: Kunde;
  id: string;
};

const VERSICHERER: Insurer[] = [
  { name: "Allianz", logo: allianz },
  { name: "Donau", logo: donau },
  { name: "GRAWE", logo: grawe },
  { name: "Oberöst.", logo: ooe },
  { name: "Generali", logo: generali },
  { name: "Wiener St.", logo: wiener },
];

const FIRMA = ["Betriebsbündel", "Haftpflicht", "(5) Fuhrpark: KH,KK", "(1) Fuhrpark: RS", "Rechtsschutz"];
const PRIVAT = ["Haushalt", "Haftpflicht", "KFZ", "Rechtsschutz", "Unfall", "Lebensversicherung"];

/** Steps of the Angebotsworkflow, the short (4) and the long (6) one. */
const STEPS_4 = ["Bedarfserhebung", "In Berechnung", "Berechnung abgeschlossen", "Beantrag"];
const STEPS_6 = ["Bedarfserhebung", "Ausschreibung", "Bedarfserhebung", "In Berechnung", "Probeantrag", "Beantrag"];

const rnd = (seed: number) => {
  const x = Math.sin(seed * 7919 + 104729) * 233280;
  return x - Math.floor(x);
};
const pick = <T,>(list: T[], seed: number) => list[Math.floor(rnd(seed) * list.length)];
const pad = (n: number) => String(n).padStart(2, "0");
const date = (d: Date) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;

export function angeboteRows(ashleyConverted: boolean): Angebot[] {
  const out: Angebot[] = [];
  const today = new Date();
  kundenRows(ashleyConverted).forEach((k, ki) => {
    const count = isInactive(k) ? 0 : Math.floor(rnd(ki * 11 + 3) * 3);
    for (let j = 0; j < count; j++) {
      const s = ki * 97 + j * 23;
      // One insurer mostly; sometimes a few, a tender to many shows as "N Versicherer".
      const r = rnd(s);
      const n = r < 0.62 ? 1 : r < 0.8 ? 2 : r < 0.9 ? 3 : 4 + Math.floor(rnd(s + 1) * 3);
      const versicherer: Insurer[] = [];
      for (let i = 0; versicherer.length < Math.min(n, VERSICHERER.length); i++) {
        const v = pick(VERSICHERER, s + 2 + i * 3);
        if (!versicherer.includes(v)) versicherer.push(v);
      }
      if (n > VERSICHERER.length) versicherer.push(...VERSICHERER.slice(0, n - versicherer.length));
      const sparte = pick(k.company ? FIRMA : PRIVAT, s + 4);
      const year = 2023 + Math.floor(rnd(s + 5) * 3);
      const day = 1 + Math.floor(rnd(s + 6) * 28);
      const month = 1 + Math.floor(rnd(s + 7) * 12);
      const long = rnd(s + 8) < 0.35;
      const steps = long ? STEPS_6 : STEPS_4;
      const st = rnd(s + 9);
      const status: AngebotStatus = st < 0.15 ? "Abgelehnt" : "Offen";
      const schritt = 1 + Math.floor(rnd(s + 10) * steps.length);
      const ago = 1 + Math.floor(rnd(s + 11) * 300);
      const seit = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago);
      const deckungVon = new Date(seit.getFullYear(), seit.getMonth(), seit.getDate() + 7);
      const deckungBis = new Date(deckungVon.getFullYear(), deckungVon.getMonth() + 5, deckungVon.getDate());
      out.push({
        key: `${k.key}-a${j}`,
        versicherer,
        sparte,
        von: `${pad(day)}.${pad(month)}.${year}`,
        bis: `${pad(day)}.${pad(month)}.${year + 10}`,
        status,
        schritt,
        schritte: steps.length,
        schrittLabel: status === "Abgelehnt" ? "Angebot nicht angenommen" : steps[schritt - 1],
        seit: date(seit),
        wartet: status === "Offen" && ago > 14 && rnd(s + 12) < 0.4,
        // A vorläufige Deckung can already be in place while the offer runs.
        deckung: status === "Offen" && rnd(s + 13) < 0.25 ? `${date(deckungVon)} bis ${date(deckungBis)}\n${versicherer[0].name}` : "-",
        kunde: k,
        id: `AG${String(10000 + ki * 7 + j).padStart(5, "0")}`,
      });
    }
  });
  return out;
}
