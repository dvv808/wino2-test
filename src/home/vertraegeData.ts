import allianz from "../assets/insurers/allianz.svg";
import donau from "../assets/insurers/donau.svg";
import generali from "../assets/insurers/generali.svg";
import grawe from "../assets/insurers/grawe.svg";
import ooe from "../assets/insurers/ooe.svg";
import wiener from "../assets/insurers/wiener.svg";
import { BERATER, isInactive, kundenRows, type Kunde } from "./kundenData";

/**
 * Contracts of Home → Bestand → Verträge (Figma Wino 8534:79712): made up per customer of Bestand → Kunden (1–3 each,
 * stable), so the Versicherungsnehmer is a real Wino file. Companies get Betriebs- / Fuhrpark contracts, people
 * private ones; a customer whose tags have all run out has only stornierte contracts.
 */

export type VertragStatus = "Aktiv" | "Storniert" | "Suspendiert";
export type Annahme = "Eigen" | "Fremd" | "Fremd konvertiert";

export type Vertrag = {
  key: string;
  versicherer: string;
  logo: string;
  polizze: string;
  sparte: string;
  von: string;
  bis: string;
  status: VertragStatus;
  annahme: Annahme;
  beschreibung: string;
  berater: string;
  betreuer: string;
  kunde: Kunde;
  id: string;
};

const VERSICHERER: [string, string][] = [
  ["Allianz", allianz],
  ["Donau", donau],
  ["GRAWE", grawe],
  ["Oberösterreich.", ooe],
  ["Generali", generali],
  ["Wiener Städt.", wiener],
];

const FIRMA: [string, string][] = [
  ["Betriebsbündel", "BU, Sachsparten, Maschinenbruch, Grundstückshaftpflicht"],
  ["Haftpflicht", "Allgemeine Haftpflicht"],
  ["(5) Fuhrpark: KH,KK", "Diverse KFZ"],
  ["(1) Fuhrpark: RS", "BU, Sachsparten, Allgemein Schutz Maschinenbruch"],
  ["Rechtsschutz", "Firma + KFZ"],
  ["Betriebsbündel", "BU, Sachsparten, Allgemein Schutz Maschinenbruch"],
];
const PRIVAT: [string, string][] = [
  ["Haushalt", "Haushalt + Eigenheim"],
  ["Haftpflicht", "Allgemeine Haftpflicht"],
  ["KFZ", "KH + Vollkasko"],
  ["Rechtsschutz", "Privat + Verkehr"],
  ["Unfall", "Unfallversicherung Freizeit"],
  ["Lebensversicherung", "Er- und Ablebensversicherung"],
];

/** Small stable pseudo-random numbers per seed. */
const rnd = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};
const pick = <T,>(list: T[], seed: number) => list[Math.floor(rnd(seed) * list.length)];
const pad = (n: number) => String(n).padStart(2, "0");

function polizze(seed: number) {
  const kind = Math.floor(rnd(seed) * 3);
  if (kind === 0) return `K.${100 + Math.floor(rnd(seed + 1) * 900)}.${10000 + Math.floor(rnd(seed + 2) * 89999)}`;
  if (kind === 1) return `AH ${String(Math.floor(1e9 + rnd(seed + 3) * 8.9e9))}`;
  return String(Math.floor(1e9 + rnd(seed + 4) * 8.9e9));
}

export function vertraegeRows(ashleyConverted: boolean): Vertrag[] {
  const out: Vertrag[] = [];
  const used = new Set<string>();
  kundenRows(ashleyConverted).forEach((k, ki) => {
    const count = 1 + Math.floor(rnd(ki * 13 + 7) * 3);
    const sparten = k.company ? FIRMA : PRIVAT;
    const gone = isInactive(k);
    for (let j = 0; j < count; j++) {
      const s = ki * 101 + j * 17;
      const [versicherer, logo] = pick(VERSICHERER, s);
      const [sparte, beschreibung] = pick(sparten, s + 5);
      const year = 2016 + Math.floor(rnd(s + 6) * 9);
      const day = 1 + Math.floor(rnd(s + 7) * 28);
      const month = 1 + Math.floor(rnd(s + 8) * 12);
      const lauf = pick([1, 3, 5, 10], s + 9);
      const r = rnd(s + 10);
      const status: VertragStatus = gone ? "Storniert" : r < 0.08 ? "Storniert" : r < 0.14 ? "Suspendiert" : "Aktiv";
      const a = rnd(s + 11);
      const annahme: Annahme = a < 0.7 ? "Eigen" : a < 0.88 ? "Fremd" : "Fremd konvertiert";
      let id = `VT${1000 + Math.floor(rnd(s + 12) * 8999)}`;
      while (used.has(id)) id = `VT${+id.slice(2) + 1}`;
      used.add(id);
      out.push({
        key: `${k.key}-${j}`,
        versicherer,
        logo,
        polizze: polizze(s + 13),
        sparte,
        von: `${pad(day)}.${pad(month)}.${year}`,
        bis: `${pad(day)}.${pad(month)}.${year + lauf}`,
        status,
        annahme,
        beschreibung,
        berater: k.berater,
        betreuer: pick(BERATER, s + 14),
        kunde: k,
        id,
      });
    }
  });
  return out;
}
