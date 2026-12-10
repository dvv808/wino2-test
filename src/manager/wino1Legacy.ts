import { useEffect, useState } from "react";
import { PHONE_BASE } from "./hrmTeam";

/**
 * Externe Quellen → Wino 1 Beschäftigungsdaten: the blocks of the former software (Wino 1), shown in the new look:
 * Systemdaten and Bankverbindung (one record each, edited inline), Fahrzeuge, Kontaktdaten, Adressen and Token &
 * Schlüssel (tables: add a row, edit a row inline, delete after a prompt). Everything starts made up per person
 * (stable; the prototype is public, so no real addresses, numbers or accounts) and is kept per person in localStorage.
 */

export type W1System = {
  personalnummer: string;
  kostenstelle: string;
  kostentraeger: string;
  loginname: string;
  winmaklerLogin: string;
  winmaklerVermittler: string;
  versicherungsnummer: string;
  versicherungsnummerLang: string;
  stellenbezeichnung: string;
  dvNr: string;
  fussballkarteVon: string;
  fussballkarteBis: string;
  sichtbar: boolean;
  loginAktiv: boolean;
  dashboard: boolean;
  zaAlsUrlaub: boolean;
  homeoffice: boolean;
  urlaubSelbst: boolean;
  freierTag: boolean;
};
export type W1Bank = { iban: string; bic: string; institut: string };
export type W1Fahrzeug = { id: string; marke: string; type: string; kennzeichen: string; kmVorsteuer: boolean; kmGeld: boolean; firmenauto: boolean; gueltigBis: string; erstzulassung: string };
export type W1Kontakt = { id: string; bereich: "Firma" | "Privat"; type: string; nummer: string; anmerkung: string };
export type W1Adresse = { id: string; plz: string; ort: string; strasse: string; land: string; gueltigBis: string };
export type W1Token = { id: string; nummer: string; ausgehaendigt: string; rueckgabe: string };

export type W1Blocks = {
  system: W1System;
  bank: W1Bank;
  fahrzeuge: W1Fahrzeug[];
  kontakte: W1Kontakt[];
  adressen: W1Adresse[];
  tokens: W1Token[];
};
export type W1TableKey = "fahrzeuge" | "kontakte" | "adressen" | "tokens";

export const KONTAKT_TYPES = ["Mobiltelefon", "Telefon", "E-Mail-Adresse", "Fax"];

export type W1BlocksInput = { name: string; personalnummer: string; firmaMail: string; firmaPhone: string };

/** FNV-1a: well mixed, so similar names (and "-car-0" / "-car-1") still get different values. Always unsigned. */
const hash = (text: string) => {
  let s = 2166136261;
  for (const ch of text) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0;
  return s;
};
const pick = <T,>(list: T[], n: number) => list[n % list.length];
const pad = (n: number, len = 2) => String(n).padStart(len, "0");
const date = (h: number, from: number, span: number) => `${pad((h % 28) + 1)}.${pad(((h >>> 3) % 12) + 1)}.${from + ((h >>> 5) % span)}`;
const letters = (h: number, len: number) =>
  Array.from({ length: len }, (_, i) => "ABCDEFGHJKLMNPRSTUVWXZ"[(h >>> (i * 3)) % 22]).join("");

const CARS: [string, string][] = [
  ["Audi", "A6"],
  ["VW", "Passat"],
  ["MINI", "Cooper D"],
  ["Mercedes", "Sprinter"],
  ["Opel", "Mokka"],
  ["Skoda", "Octavia"],
  ["VW", "Golf"],
  ["Audi", "A4 Avant"],
];
const STREETS = ["Waldweg", "Ennsstraße", "Talbachgasse", "Birkenweg", "Sonnenhang", "Rohrmoosstraße", "Lindenallee", "Bergblickweg"];
const PLACES: [string, string][] = [
  ["8970", "Schladming"],
  ["8967", "Haus"],
  ["8972", "Ramsau am Dachstein"],
  ["8962", "Gröbming"],
  ["8605", "Kapfenberg"],
  ["8971", "Rohrmoos-Untertal"],
];
const BANKS: [string, string][] = [
  ["Raiffeisenbank Schladming-Gröbming", "RZSTAT2G"],
  ["Steiermärkische Sparkasse", "STSPAT2G"],
  ["BAWAG P.S.K.", "BAWAATWW"],
  ["Volksbank Steiermark", "VBOEATWW"],
];

/** The made-up starting record of a person (stable per name). */
export function wino1BlocksDefault(input: W1BlocksInput): W1Blocks {
  const h = hash(input.name);
  const parts = input.name.split(" ");
  const kurz = (parts[parts.length - 1].slice(0, 2) + parts[0].slice(0, 2)).toUpperCase().replace(/[^A-Z]/g, "X");
  const [ort, ortPlz] = [pick(PLACES, h)[1], pick(PLACES, h)[0]];
  const [bankName, bic] = pick(BANKS, h >>> 2);
  const ibanDigits = Array.from({ length: 16 }, (_, i) => (h >>> (i % 24)) % 10 + i * 7).map((n) => n % 10).join("");
  const carCount = 1 + (h % 3);
  return {
    system: {
      personalnummer: input.personalnummer,
      kostenstelle: input.personalnummer,
      kostentraeger: String(12000 + ((h >>> 4) % 6) * 100),
      loginname: `WINTER\\${kurz}`,
      winmaklerLogin: "",
      winmaklerVermittler: kurz,
      versicherungsnummer: String(3000 + (h % 900)),
      versicherungsnummerLang: `${3000 + (h % 900)}${pad((h >>> 2) % 28 + 1)}${pad((h >>> 6) % 12 + 1)}${pad(60 + ((h >>> 8) % 40))}`,
      stellenbezeichnung: "",
      dvNr: "",
      fussballkarteVon: "",
      fussballkarteBis: "",
      sichtbar: true,
      loginAktiv: true,
      dashboard: h % 4 !== 0,
      zaAlsUrlaub: h % 3 !== 0,
      homeoffice: h % 2 === 0,
      urlaubSelbst: h % 5 === 0,
      freierTag: false,
    },
    bank: { iban: `AT${pad(10 + (h % 89))} ${ibanDigits.slice(0, 4)} ${ibanDigits.slice(4, 8)} ${ibanDigits.slice(8, 12)} ${ibanDigits.slice(12, 16)}`, bic, institut: bankName },
    fahrzeuge: Array.from({ length: carCount }, (_, i) => {
      const k = hash(`${input.name}-car-${i}`);
      const [marke, type] = pick(CARS, k + i * 3);
      return {
        id: `f${i}`,
        marke,
        type,
        kennzeichen: `GB-${(k % 900) + 100}${letters(k, 2)}`,
        kmVorsteuer: false,
        kmGeld: i > 0 || h % 2 === 0,
        firmenauto: i === 0 && h % 2 === 1,
        gueltigBis: date(k, 2026, 3),
        erstzulassung: date(k >>> 2, 2016, 8),
      };
    }),
    kontakte: [
      { id: "k0", bereich: "Firma", type: "Mobiltelefon", nummer: `${PHONE_BASE} 9${pad(h % 100)}`, anmerkung: "" },
      { id: "k1", bereich: "Firma", type: "E-Mail-Adresse", nummer: input.firmaMail, anmerkung: "" },
      { id: "k2", bereich: "Firma", type: "Telefon", nummer: input.firmaPhone, anmerkung: "" },
    ].filter((k) => k.nummer) as W1Kontakt[],
    adressen: [
      ...(h % 2 === 0 ? [{ id: "a1", plz: "8970", ort: "Schladming", strasse: `${pick(STREETS, h >>> 3)} ${(h % 60) + 2}/${(h % 9) + 1}`, land: "Österreich", gueltigBis: date(h >>> 1, 2018, 5) }] : []),
      { id: "a0", plz: ortPlz, ort, strasse: `${pick(STREETS, h)} ${(h % 120) + 1}`, land: "Österreich", gueltigBis: "" },
    ],
    tokens: [
      { id: "t0", nummer: `EH${letters(h, 3)}${(h % 9000) + 1000}`, ausgehaendigt: date(h >>> 2, 2010, 14), rueckgabe: "" },
      ...(h % 3 !== 2 ? [{ id: "t1", nummer: `Token Alarmanlage Nr.: ${(h % 40) + 1}`, ausgehaendigt: "", rueckgabe: "" }] : []),
    ],
  };
}

// ---------------------------------------------------------------- saved edits

const KEY = "wino.wino1.blocks.v1";
const listeners = new Set<() => void>();
function readAll(): Record<string, Partial<W1Blocks>> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Partial<W1Blocks>>;
  } catch {
    return {};
  }
}
/** The record: the made-up start, with what was saved on top (per block). */
export function wino1BlocksOf(input: W1BlocksInput): W1Blocks {
  return { ...wino1BlocksDefault(input), ...(readAll()[input.name] ?? {}) };
}
export function saveWino1Blocks(name: string, part: Partial<W1Blocks>) {
  try {
    const all = readAll();
    localStorage.setItem(KEY, JSON.stringify({ ...all, [name]: { ...(all[name] ?? {}), ...part } }));
  } catch {
    // not saved
  }
  listeners.forEach((fn) => fn());
}
/** Re-renders when a block is saved (here or in another tab). */
export function useWino1BlocksVersion() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const fn = () => setV((x) => x + 1);
    listeners.add(fn);
    const storage = (event: StorageEvent) => event.key === KEY && fn();
    window.addEventListener("storage", storage);
    return () => {
      listeners.delete(fn);
      window.removeEventListener("storage", storage);
    };
  }, []);
  return v;
}
