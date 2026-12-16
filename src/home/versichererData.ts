import allcura from "../assets/insurers/allcura.svg";
import allianz from "../assets/insurers/allianz.svg";
import chubb from "../assets/insurers/chubb.svg";
import donau from "../assets/insurers/donau.svg";
import ergo from "../assets/insurers/ergo.svg";
import generali from "../assets/insurers/generali.svg";
import grawe from "../assets/insurers/grawe.svg";
import merkur from "../assets/insurers/merkur.svg";
import ooe from "../assets/insurers/ooe.svg";
import standardlife from "../assets/insurers/standardlife.svg";
import uniqa from "../assets/insurers/uniqa.svg";
import vav from "../assets/insurers/vav.svg";
import wiener from "../assets/insurers/wiener.svg";
import wuestenrot from "../assets/insurers/wuestenrot.svg";
import zurich from "../assets/insurers/zurich.svg";

/**
 * Home → Bestand → Versicherer (Figma Wino 8534:82038). One row per Direktion of an insurer; the first row of an
 * insurer carries logo, name and star. Contact people are made up (example domains, made-up numbers, as in Figma):
 * the prototype is public, never real people.
 */

export type LinkKind = "Maklerportal" | "Sachverständigen" | "Schaden";
export type Kontakt = { name: string; rolle: string; phone: string; mail: string };
export type VersichererRow = {
  key: string;
  versicherer: string;
  logo: string;
  /** First row of this insurer (logo, name, star). */
  first: boolean;
  partner: boolean;
  direktion: string;
  kontakte: Kontakt[];
  links: LinkKind[];
  id: string;
};

const INSURERS: { name: string; logo: string; partner?: false }[] = [
  { name: "Allianz", logo: allianz },
  { name: "Donau", logo: donau },
  { name: "Generali", logo: generali },
  { name: "GRAWE", logo: grawe },
  { name: "Merkur", logo: merkur },
  { name: "Oberösterreichische", logo: ooe },
  { name: "UNIQA", logo: uniqa },
  { name: "VAV", logo: vav },
  { name: "Wiener Städtische", logo: wiener },
  { name: "Zürich", logo: zurich },
  { name: "Allcura", logo: allcura },
  { name: "Chubb", logo: chubb },
  { name: "Ergo", logo: ergo },
  { name: "Standard Life", logo: standardlife, partner: false },
  { name: "Wüstenrot", logo: wuestenrot, partner: false },
];

const DIREKTIONEN = ["GD Wien", "RD Süd", "RD Mitte", "LD Steiermark", "LD Salzburg", "LD Graz", "LD Oberösterreich", "LD Kärnten", "LD Tirol"];
const NAMES: [string, string, string][] = [
  ["Frau", "Müller", "Immobilienberaterin"], ["Herr", "Schmidt", "Kundenberater"], ["Frau", "Becker", "Kundenbetreuerin"],
  ["Herr", "Fischer", "Kundenbetreuer"], ["Frau", "Schneider", "Kundenbetreuerin"], ["Herr", "Braun", "Kundenberater"],
  ["Frau", "Weber", "Kundenbetreuerin"], ["Herr", "Hoffmann", "Kundenberater"], ["Frau", "Zimmermann", "Immobilienberaterin"],
  ["Herr", "Schwarz", "Kundenbetreuer"], ["Frau", "Klein", "Kundenberaterin"], ["Herr", "Wolf", "Kundenbetreuer"],
  ["Frau", "Lange", "Kundenberaterin"], ["Herr", "Richter", "Kundenbetreuer"], ["Frau", "Krause", "Schadenreferentin"],
  ["Herr", "Huber", "Maklerbetreuer"], ["Frau", "Wagner", "Maklerbetreuerin"], ["Herr", "Bauer", "Schadenreferent"],
];
const MAILS = ["kontakt", "info", "service", "anfragen", "hilfe", "support"];
const DOMAINS = ["beispiel.at", "mustermann.at"];

function rnd(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function kontakt(seed: number): Kontakt {
  const [anrede, name, rolle] = NAMES[Math.floor(rnd(seed) * NAMES.length)];
  const d = (n: number) => Math.floor(rnd(seed + n) * 90 + 10);
  return {
    name: `${anrede} ${name}`,
    rolle,
    phone: `+43 12 ${d(1)} ${d(2)} ${Math.floor(rnd(seed + 3) * 9)} ${Math.floor(rnd(seed + 4) * 9)}`,
    mail: `${MAILS[Math.floor(rnd(seed + 5) * MAILS.length)]}@${DOMAINS[Math.floor(rnd(seed + 6) * DOMAINS.length)]}`,
  };
}

let cache: VersichererRow[] | null = null;

export function versichererRows(): VersichererRow[] {
  if (cache) return cache;
  const rows: VersichererRow[] = [];
  const ids = new Set<string>();
  INSURERS.forEach((ins, i) => {
    const count = ins.partner === false ? 1 : 2 + Math.floor(rnd(i * 7 + 1) * 2.4);
    const used = new Set<string>();
    for (let k = 0; k < count; k++) {
      const seed = i * 101 + k * 13;
      let direktion = DIREKTIONEN[Math.floor(rnd(seed + 2) * DIREKTIONEN.length)];
      for (let n = 0; used.has(direktion) && n < DIREKTIONEN.length; n++) direktion = DIREKTIONEN[(DIREKTIONEN.indexOf(direktion) + 1) % DIREKTIONEN.length];
      used.add(direktion);
      let id = `V${1000 + Math.floor(rnd(seed + 8) * 9000)}`;
      while (ids.has(id)) id = `V${Number(id.slice(1)) + 1}`;
      ids.add(id);
      const partner = ins.partner !== false;
      const more = partner ? 1 + Math.floor(rnd(seed + 9) * (k === 0 && i === 0 ? 8 : 3)) : 0;
      const links: LinkKind[] = partner
        ? (["Maklerportal", "Sachverständigen", "Schaden"] as LinkKind[]).filter((_, n) => rnd(seed + 20 + n) > 0.45)
        : [];
      if (partner && !links.length) links.push("Maklerportal");
      rows.push({
        key: `${ins.name}-${k}`,
        versicherer: ins.name,
        logo: ins.logo,
        first: k === 0,
        partner,
        direktion: partner ? direktion : "",
        kontakte: partner ? Array.from({ length: 1 + more }, (_, n) => kontakt(seed * 3 + n * 17)) : [],
        links,
        id: partner ? id : "",
      });
    }
  });
  cache = rows;
  return rows;
}
