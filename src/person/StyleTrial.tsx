import { useEffect, useState } from "react";

/**
 * Two option bars (Dave, Dec 2026), only on Julia Atkinson's partner file: one switches six looks of the third nav,
 * the other six looks of the page background and the panel heads, to test them on different screens. Sets `data-nav`
 * / `data-bg` on <html>; colours in styles.css ("New nav / page / head look"). Kept in localStorage. Remove once
 * Dave has picked.
 */
const NAV = [
  "Weiß, aktiv dunkel (aktuell)",
  "Standard wie bisher: Band #E2E7EC, aktiv weiß",
  "Dunkles Band #444F56, aktiv weiß",
  "Blaugraues Band #BACCD5, aktiv weiß",
  "Helles Band #F5F8FA, aktiv hellblau mit blauem Rand",
  "Weiß, Pills weiß mit Rand, aktiv dunkel",
];
const BG = [
  "Seite #D8E0E6, Köpfe dunkler Lichtschein (aktuell)",
  "Seite #D8E0E6, Köpfe heller Karten-Verlauf",
  "Seite #D8E0E6, Köpfe Standard-Blaugrau",
  "Seite dunkler #C6D2DA, Köpfe tiefer Lichtschein",
  "Seite hell #EBF1F5, Köpfe dunkler Lichtschein",
  "Seite #D8E0E6, Köpfe dunkel mit weißer Schrift",
];

function useOption(key: string, attr: "nav" | "bg") {
  const [pick, setPick] = useState(() => localStorage.getItem(key) ?? "1");
  useEffect(() => {
    localStorage.setItem(key, pick);
    document.documentElement.dataset[attr] = pick;
  }, [key, attr, pick]);
  useEffect(() => () => void delete document.documentElement.dataset[attr], [attr]);
  return [pick, setPick] as const;
}

function Row({ label, hints, pick, setPick }: { label: string; hints: string[]; pick: string; setPick: (v: string) => void }) {
  const keys = (e: React.KeyboardEvent) => {
    const i = Number(pick) - 1;
    if (e.key === "ArrowRight") setPick(String(((i + 1) % hints.length) + 1));
    if (e.key === "ArrowLeft") setPick(String(((i + hints.length - 1) % hints.length) + 1));
  };
  return (
    <div className="style-trial-row" role="radiogroup" aria-label={label} onKeyDown={keys}>
      <span className="style-trial-label">{label}</span>
      {hints.map((hint, i) => {
        const id = String(i + 1);
        return (
          <button key={id} type="button" role="radio" aria-checked={pick === id} tabIndex={pick === id ? 0 : -1}
            className={pick === id ? "on" : ""} title={hint} onClick={() => setPick(id)}>
            {id}
          </button>
        );
      })}
    </div>
  );
}

export function StyleTrial() {
  const [nav, setNav] = useOption("wino.trial.nav.v1", "nav");
  const [bg, setBg] = useOption("wino.trial.bg.v1", "bg");
  const [hidden, setHidden] = useState(false);
  if (hidden) {
    return (
      <div className="style-trial">
        <button type="button" className="style-trial-hide" onClick={() => setHidden(false)}>Optionen zeigen</button>
      </div>
    );
  }
  return (
    <div className="style-trial">
      <Row label="Navigation" hints={NAV} pick={nav} setPick={setNav} />
      <Row label="Hintergrund & Köpfe" hints={BG} pick={bg} setPick={setBg} />
      <button type="button" className="style-trial-hide" onClick={() => setHidden(true)}>Ausblenden</button>
    </div>
  );
}
