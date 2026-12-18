import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";
import { ChecksList, Count, DateBoxes, Radio, type PanelSection } from "../dms/TableFilter";

/**
 * Column filters of the Honorar tables.
 *
 * A filter is stored as one string per column:
 *  - plain text            -> "contains" match (typed into the input under the column title)
 *  - "\u0001L" + JSON      -> list of exact values picked in the popover
 *  - "\u0001D" + "from|to" -> date range (ISO dates)
 *  - "\u0001N" + "min|max" -> number range
 *  - "\u0001G" + JSON      -> picked values per group (e.g. Workflow, Personen): any within a group, every group must match
 * The popover offers the filter that fits the content of the column.
 */
const MARK = "\u0001";
const DATE = /(\d{1,2})\.(\d{1,2})\.(\d{4})/;
const NUMBER = /^-?\d{1,3}(?:\.\d{3})*,\d{2}\b/;

type Kind = "date" | "number" | "list";

function toIso(text: string): string | null {
  const hit = DATE.exec(text);
  if (!hit) return null;
  return `${hit[3]}-${hit[2].padStart(2, "0")}-${hit[1].padStart(2, "0")}`;
}

function toNumber(text: string): number | null {
  const hit = NUMBER.exec(text.trim());
  if (!hit) return null;
  return Number(hit[0].replace(/\./g, "").replace(",", "."));
}

function kindOf(samples: string[]): Kind {
  const filled = samples.filter((sample) => sample.trim() !== "");
  if (filled.length === 0) return "list";
  const share = (test: (text: string) => boolean) => filled.filter(test).length / filled.length;
  if (share((text) => toIso(text) !== null) >= 0.6) return "date";
  if (share((text) => toNumber(text) !== null) >= 0.6) return "number";
  return "list";
}

function formatIso(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

export function matchesFilter(value: string | undefined, text: string) {
  if (!value) return true;
  if (value[0] !== MARK) {
    const query = value.trim().toLowerCase();
    return !query || text.toLowerCase().includes(query);
  }
  const kind = value[1];
  const payload = value.slice(2);
  if (kind === "L") {
    try {
      // Options are listed trimmed, so the cell text is compared trimmed too.
      return (JSON.parse(payload) as string[]).includes(text.trim());
    } catch {
      return true;
    }
  }
  if (kind === "G") {
    try {
      const groups = JSON.parse(payload) as Record<string, string[]>;
      return Object.values(groups).every((picked) => picked.length === 0 || picked.some((token) => text.includes(token)));
    } catch {
      return true;
    }
  }
  const [from = "", to = ""] = payload.split("|");
  if (kind === "D") {
    const iso = toIso(text);
    if (!iso) return false;
    return (!from || iso >= from) && (!to || iso <= to);
  }
  const num = toNumber(text);
  if (num === null) return false;
  return (from === "" || num >= Number(from)) && (to === "" || num <= Number(to));
}

export function isEncodedFilter(value: string | undefined) {
  return Boolean(value && value[0] === MARK);
}

export function filterDisplay(value: string | undefined) {
  if (!value) return "";
  if (value[0] !== MARK) return value;
  const kind = value[1];
  const payload = value.slice(2);
  if (kind === "L") {
    try {
      const count = (JSON.parse(payload) as string[]).length;
      return `${count} ausgewählt`;
    } catch {
      return "";
    }
  }
  if (kind === "G") {
    try {
      const count = Object.values(JSON.parse(payload) as Record<string, string[]>).flat().length;
      return `${count} ausgewählt`;
    } catch {
      return "";
    }
  }
  const [from = "", to = ""] = payload.split("|");
  const show = (part: string) => (kind === "D" ? formatIso(part) : part.replace(".", ","));
  if (from && to) return `${show(from)} – ${show(to)}`;
  if (from) return `ab ${show(from)}`;
  if (to) return `bis ${show(to)}`;
  return "";
}

/** Props for the small text input under a column title: encoded filters are shown read-only and cleared with Backspace. */
export function filterInputProps(value: string | undefined, onChange: (next: string) => void) {
  const encoded = isEncodedFilter(value);
  return {
    value: filterDisplay(value),
    readOnly: encoded,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      if (!encoded) onChange(event.target.value);
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (encoded && (event.key === "Backspace" || event.key === "Delete")) onChange("");
    },
  };
}

export type FilterGroup = { label: string; options: string[]; render?: (option: string) => ReactNode };

/** Above a table while any column filter is set: how many rows are left, and one click to clear every filter. */
export function FilterSummary({
  filters,
  shown,
  total,
  unit = "Rechnungen",
  onReset,
}: {
  filters: Record<string, string | undefined>;
  shown: number;
  total: number;
  unit?: string;
  onReset: () => void;
}) {
  const active = Object.values(filters).filter(Boolean).length;
  if (!active) return null;
  return (
    <div className="hn-filter-summary" role="status">
      <Icon16 />
      <span>
        <strong>
          {shown} von {total}
        </strong>{" "}
        {unit} · {active} Filter aktiv
      </span>
      <button type="button" className="hn-link" onClick={onReset}>
        Alle Filter zurücksetzen
      </button>
    </div>
  );
}

function Icon16() {
  return <img src={a.filterLines} alt="" width={16} height={16} />;
}

/** Long pick lists get a search field. */
const SEARCH_FROM = 8;

export function ColumnFilter({
  label,
  value,
  samples,
  onChange,
  groups,
}: {
  label: string;
  value: string;
  samples: string[];
  onChange: (next: string) => void;
  /**
   * Sorted pick lists instead of every distinct cell text, e.g. Workflow types and the people working on them.
   * `render` draws an option (e.g. with the person's avatar); options match when the cell text contains them.
   */
  groups?: FilterGroup[];
}) {
  // Same panel as the Kunden column filters (TableFilter.tsx, Figma Wino 23581:139685): 297px card under the icon,
  // tick / radio rows, search with "Ausgewählt" for long lists, Von / Bis date boxes; edits are a draft until Speichern.
  const [pos, setPos] = useState<{ top: number; left: number; max: number } | null>(null);
  const [draft, setDraft] = useState("");
  const button = useRef<HTMLButtonElement | null>(null);
  const pop = useRef<HTMLDivElement | null>(null);
  const kind = useMemo(() => kindOf(samples), [samples]);
  const options = useMemo(
    () => Array.from(new Set(samples.map((sample) => sample.trim()).filter(Boolean))).sort((x, y) => x.localeCompare(y, "de")),
    [samples],
  );

  const place = () => {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.max(8, Math.min(rect.left + 12, window.innerWidth - 297 - 8));
    const top = rect.bottom + 4;
    setPos({ top, left, max: Math.max(240, window.innerHeight - top - 16) });
  };
  useLayoutEffect(() => {
    if (!pos) return;
    const away = (event: MouseEvent) => {
      const t = event.target as Node;
      if (!pop.current?.contains(t) && !button.current?.contains(t)) setPos(null);
    };
    const esc = (event: KeyboardEvent) => event.key === "Escape" && setPos(null);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", place);
    };
  }, [pos]);

  const parse = <T,>(v: string, code: string, fallback: T): T => {
    if (v[0] !== MARK || v[1] !== code) return fallback;
    try {
      return JSON.parse(v.slice(2)) as T;
    } catch {
      return fallback;
    }
  };
  const countIn = (v: string) => {
    if (!isEncodedFilter(v)) return 0;
    if (v[1] === "L") return parse<string[]>(v, "L", []).length;
    if (v[1] === "G") return Object.values(parse<Record<string, string[]>>(v, "G", {})).flat().length;
    return 1;
  };
  const count = countIn(value);
  const draftCount = countIn(draft);
  const title = `Filtern nach ${label}`;

  let body: ReactNode = null;
  if (groups) {
    // Groups (e.g. Workflow, Personen): one tick list with a heading per group; picks stay per group.
    const SEP = "\u0002";
    const picked = Object.entries(parse<Record<string, string[]>>(draft, "G", {})).flatMap(([g, list]) => list.map((o) => `${g}${SEP}${o}`));
    const shown = groups.filter((g) => g.options.length);
    const section = {
      kind: "checks",
      title,
      search: shown.reduce((n, g) => n + g.options.length, 0) >= SEARCH_FROM,
      options: shown.flatMap((g) => g.options.map((o) => ({ value: `${g.label}${SEP}${o}`, label: g.render ? "" : o, node: g.render?.(o) }))),
      groups: shown.map((g) => ({ label: g.label, values: g.options.map((o) => `${g.label}${SEP}${o}`) })),
      test: () => true,
    } as Extract<PanelSection<unknown>, { kind: "checks" }>;
    body = (
      <section className="tf-sec">
        <h4>
          {title}
          <Count n={draftCount} />
        </h4>
        <ChecksList
          section={section}
          picked={picked}
          onChange={(next) => {
            const byGroup: Record<string, string[]> = {};
            for (const entry of next) {
              const [g, o] = entry.split(SEP);
              (byGroup[g] ??= []).push(o);
            }
            setDraft(next.length ? `${MARK}G${JSON.stringify(byGroup)}` : "");
          }}
        />
      </section>
    );
  } else if (kind === "list") {
    const section = {
      kind: "checks",
      title,
      search: options.length >= SEARCH_FROM,
      options: options.map((o) => ({ value: o, label: o })),
      test: () => true,
    } as Extract<PanelSection<unknown>, { kind: "checks" }>;
    body = (
      <section className="tf-sec">
        <h4>
          {title}
          <Count n={draftCount} />
        </h4>
        {options.length ? (
          <ChecksList section={section} picked={parse<string[]>(draft, "L", [])} onChange={(next) => setDraft(next.length ? `${MARK}L${JSON.stringify(next)}` : "")} />
        ) : (
          <p className="hn-filter-empty">Keine Werte</p>
        )}
      </section>
    );
  } else {
    const code = kind === "date" ? "D" : "N";
    const [from = "", to = ""] = draft[0] === MARK && draft[1] === code ? draft.slice(2).split("|") : [];
    const set = (f: string, t: string) => setDraft(f || t ? `${MARK}${code}${f}|${t}` : "");
    const custom = Boolean(from || to);
    body = (
      <section className="tf-sec">
        <h4>
          {title}
          <Count n={draftCount} />
        </h4>
        <div className="tf-opts" role="radiogroup" aria-label={title}>
          <Radio on={!custom} label="Alle" onPick={() => set("", "")} />
          <Radio on={custom} label="Benutzerdefiniert" onPick={() => undefined} />
        </div>
        {kind === "date" ? (
          <>
            <DateBoxes label="Von" value={from} onChange={(iso) => set(iso, to)} />
            <DateBoxes label="Bis" value={to} onChange={(iso) => set(from, iso)} />
          </>
        ) : (
          <>
            <label className="tf-date-row">
              <span className="tf-date-label">Von</span>
              <input className="text-field tf-num" inputMode="decimal" value={from} onChange={(event) => set(event.target.value.replace(",", "."), to)} />
            </label>
            <label className="tf-date-row">
              <span className="tf-date-label">Bis</span>
              <input className="text-field tf-num" inputMode="decimal" value={to} onChange={(event) => set(from, event.target.value.replace(",", "."))} />
            </label>
          </>
        )}
      </section>
    );
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className={count || pos ? "hn-st-filter tf-trigger active" : "hn-st-filter tf-trigger"}
        aria-label={`${label} filtern${count ? ` (${count} aktiv)` : ""}`}
        aria-expanded={Boolean(pos)}
        onClick={() => {
          if (pos) return setPos(null);
          setDraft(isEncodedFilter(value) ? value : "");
          place();
        }}
      >
        <img src={a.colFilter} alt="" width={34} height={34} />
        <Count n={count} />
      </button>
      {pos
        ? createPortal(
            <div className="tf-pop" ref={pop} role="dialog" aria-label={`${label} filtern`} style={{ top: pos.top, left: pos.left, maxHeight: pos.max }}>
              <div className="tf-body">{body}</div>
              <footer className="tf-foot">
                <button
                  type="button"
                  className="tf-reset"
                  onClick={() => {
                    if (isEncodedFilter(value)) onChange("");
                    setPos(null);
                  }}
                >
                  Zurücksetzen
                </button>
                <button
                  type="button"
                  className="tf-save"
                  onClick={() => {
                    // Typed text under the header stays unless something was picked here.
                    if (draft || isEncodedFilter(value)) onChange(draft);
                    setPos(null);
                  }}
                >
                  Speichern{draftCount ? ` (${draftCount})` : ""}
                </button>
              </footer>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
