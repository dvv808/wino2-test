import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as a from "../assets/index";

/**
 * Column filter panels of the standard table (Figma Wino 23581:139685, "FILTER"). A column passes `panel`
 * sections; the header then shows the filter icon with a red counter (number of filters set in that column) and
 * opens a 297px panel: Sortieren (radio Aufsteigend / Absteigend), Filtern (tick boxes, optionally with a search,
 * an "Ausgewählt" block and groups), single choice (Alle / Ist leer …), Benutzerdefinierte Auswahl (Excel-like text
 * conditions + the "Benutzerdefinierte Filter" dialog) and date ranges. Zurücksetzen / Speichern at the bottom.
 *
 * Sorting (Figma note "Sortier Filter"): the sort set last wins; without one the first sortable column ascending is
 * the base order.
 */

export type PanelOption = { value: string; label: string; icon?: string; node?: ReactNode };

export type PanelSection<Row> =
  | { kind: "sort"; title: string; asc: string; desc: string; compare: (x: Row, y: Row) => number }
  | {
      kind: "checks";
      title: string;
      options: PanelOption[];
      test: (row: Row, value: string) => boolean;
      /** Long lists: search field, "Ausgewählt" block and the options in groups (e.g. by Ort, Innen- / Außendienst). */
      search?: boolean;
      groups?: { label: string; values: string[] }[];
    }
  | { kind: "radio"; title: string; options: (PanelOption & { test?: (row: Row) => boolean })[] }
  | { kind: "text"; title: string; text: (row: Row) => string }
  | { kind: "date"; title: string; date: (row: Row) => string | null };

/** Excel-like text conditions (Benutzerdefinierte Auswahl and the dialog). */
export const TEXT_OPS = [
  { id: "eq", label: "Ist gleich", dialog: "entspricht" },
  { id: "neq", label: "Ist nicht gleich", dialog: "entspricht nicht" },
  { id: "starts", label: "Beginnt mit", dialog: "beginnt mit" },
  { id: "ends", label: "Endet mit", dialog: "endet mit" },
  { id: "has", label: "Enthält", dialog: "enthält" },
  { id: "hasnt", label: "Enthält nicht", dialog: "enthält nicht" },
] as const;
type Op = (typeof TEXT_OPS)[number]["id"];

type Custom = { op1: Op | ""; v1: string; join: "und" | "oder"; op2: Op | ""; v2: string };
type TextValue = { op: Op | ""; value: string; custom?: Custom };
type DateValue = { custom: boolean; from: string; to: string };
type SectionValue = string[] | string | TextValue | DateValue | undefined;
/** Values of one column: one entry per section index. */
export type PanelValues = Record<number, SectionValue>;
export type SortState = { key: string; index: number; dir: "asc" | "desc" } | null;

function applyOp(op: Op | "", value: string, text: string) {
  const v = value.trim().toLocaleLowerCase("de-AT");
  const t = text.trim().toLocaleLowerCase("de-AT");
  if (!op || !v) return true;
  if (op === "eq") return t === v;
  if (op === "neq") return t !== v;
  if (op === "starts") return t.startsWith(v);
  if (op === "ends") return t.endsWith(v);
  if (op === "has") return t.includes(v);
  return !t.includes(v);
}

const customSet = (c?: Custom) => !!c && ((!!c.op1 && !!c.v1.trim()) || (!!c.op2 && !!c.v2.trim()));

/** How many filters are set in a column (the red counter). Sorting does not count. */
export function panelCount<Row>(sections: PanelSection<Row>[] | undefined, values: PanelValues | undefined) {
  if (!sections || !values) return 0;
  return sections.reduce((sum, section, i) => {
    const v = values[i];
    if (section.kind === "checks") return sum + ((v as string[] | undefined)?.length ?? 0);
    if (section.kind === "radio") return sum + (v ? 1 : 0);
    if (section.kind === "text") {
      const t = v as TextValue | undefined;
      return sum + (t?.op && t.value.trim() ? 1 : 0) + (customSet(t?.custom) ? 1 : 0);
    }
    if (section.kind === "date") {
      const d = v as DateValue | undefined;
      return sum + (d?.custom && (d.from || d.to) ? 1 : 0);
    }
    return sum;
  }, 0);
}

export function panelMatches<Row>(sections: PanelSection<Row>[] | undefined, values: PanelValues | undefined, row: Row) {
  if (!sections || !values) return true;
  return sections.every((section, i) => {
    const v = values[i];
    if (section.kind === "checks") {
      const picked = (v as string[] | undefined) ?? [];
      return !picked.length || picked.some((value) => section.test(row, value));
    }
    if (section.kind === "radio") {
      const option = v ? section.options.find((o) => o.value === v) : undefined;
      return !option?.test || option.test(row);
    }
    if (section.kind === "text") {
      const t = v as TextValue | undefined;
      if (!t) return true;
      const text = section.text(row);
      if (!applyOp(t.op, t.value, text)) return false;
      const c = t.custom;
      if (!customSet(c) || !c) return true;
      const one = c.op1 && c.v1.trim() ? applyOp(c.op1, c.v1, text) : null;
      const two = c.op2 && c.v2.trim() ? applyOp(c.op2, c.v2, text) : null;
      if (one === null) return two ?? true;
      if (two === null) return one;
      return c.join === "und" ? one && two : one || two;
    }
    if (section.kind === "date") {
      const d = v as DateValue | undefined;
      if (!d?.custom || (!d.from && !d.to)) return true;
      const date = section.date(row);
      if (!date) return false;
      return (!d.from || date >= d.from) && (!d.to || date <= d.to);
    }
    return true;
  });
}

/** Sorted rows: the sort set last, otherwise the first sort section of `columns` ascending (the base order). */
export function sortRows<Row>(rows: Row[], columns: { key: string; panel?: PanelSection<Row>[] }[], sort: SortState) {
  let section: PanelSection<Row> | undefined;
  let dir: "asc" | "desc" = "asc";
  if (sort) {
    section = columns.find((c) => c.key === sort.key)?.panel?.[sort.index];
    dir = sort.dir;
  } else {
    section = columns.flatMap((c) => c.panel ?? []).find((s) => s.kind === "sort");
  }
  if (!section || section.kind !== "sort") return rows;
  const compare = section.compare;
  return [...rows].sort((x, y) => (dir === "asc" ? compare(x, y) : compare(y, x)));
}

/* ---------- Panel UI ---------- */

export function Count({ n }: { n: number }) {
  return n ? <span className="tf-count">{n}</span> : null;
}

export function Radio({ on, label, icon, node, onPick }: { on: boolean; label: string; icon?: string; node?: ReactNode; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={on ? "tf-opt on" : "tf-opt"} onClick={onPick}>
      <img src={on ? a.radioOn : a.radioOff} alt="" width={24} height={24} />
      {icon ? <img src={icon} alt="" width={24} height={24} /> : null}
      {node}
      <span>{label}</span>
    </button>
  );
}

export function Tick({ on, label, icon, node, onToggle }: { on: boolean; label: string; icon?: string; node?: ReactNode; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} className={on ? "tf-opt tick on" : "tf-opt tick"} onClick={onToggle}>
      <span className="tf-box">{on ? <img src={a.hnCheckTick} alt="" width={16} height={16} /> : null}</span>
      {icon ? <img src={icon} alt="" width={24} height={24} /> : null}
      {node}
      <span>{label}</span>
    </button>
  );
}

/** Date as three boxes TT / MM / JJJJ + calendar button (native picker), Figma "Von / Bis". */
export function DateBoxes({ label, value, onChange }: { label: string; value: string; onChange: (iso: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [y = "", m = "", d = ""] = value ? value.split("-") : [];
  const [parts, setParts] = useState({ d, m, y });
  useEffect(() => setParts({ d, m, y }), [d, m, y]);
  const commit = (next: { d: string; m: string; y: string }) => {
    setParts(next);
    if (next.d && next.m && next.y.length === 4) onChange(`${next.y}-${next.m.padStart(2, "0")}-${next.d.padStart(2, "0")}`);
    else if (!next.d && !next.m && !next.y) onChange("");
  };
  const box = (key: "d" | "m" | "y", placeholder: string, max: number) => (
    <input
      className="tf-date-box"
      inputMode="numeric"
      aria-label={`${label} ${placeholder}`}
      placeholder={placeholder}
      maxLength={max}
      value={parts[key]}
      onChange={(event) => commit({ ...parts, [key]: event.target.value.replace(/\D/g, "") })}
    />
  );
  return (
    <div className="tf-date-row">
      <span className="tf-date-label">{label}</span>
      {box("d", "TT", 2)}
      {box("m", "MM", 2)}
      {box("y", "JJJJ", 4)}
      <button type="button" className="tf-cal" aria-label={`${label}: Kalender öffnen`} onClick={() => picker.current?.showPicker?.()}>
        <img src={a.tfCalendar} alt="" width={17} height={16} />
      </button>
      <input ref={picker} className="tf-date-native" type="date" tabIndex={-1} aria-hidden value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

export function ChecksList<Row>({ section, picked, onChange }: { section: Extract<PanelSection<Row>, { kind: "checks" }>; picked: string[]; onChange: (next: string[]) => void }) {
  const [query, setQuery] = useState("");
  const toggle = (value: string) => onChange(picked.includes(value) ? picked.filter((v) => v !== value) : [...picked, value]);
  const byValue = new Map(section.options.map((o) => [o.value, o]));
  const option = (value: string) => {
    const o = byValue.get(value);
    return o ? <Tick key={value} on={picked.includes(value)} label={o.label} icon={o.icon} node={o.node} onToggle={() => toggle(value)} /> : null;
  };
  const alle = <Tick on={!picked.length} label="Alle" onToggle={() => onChange([])} />;
  if (!section.search) {
    return (
      <div className="tf-opts">
        {alle}
        {section.options.map((o) => option(o.value))}
      </div>
    );
  }
  const needle = query.trim().toLocaleLowerCase("de-AT");
  const hit = (value: string) => !needle || (byValue.get(value)?.label ?? value).toLocaleLowerCase("de-AT").includes(needle);
  const groups = section.groups ?? [{ label: "", values: section.options.map((o) => o.value) }];
  return (
    <div className="tf-searchbox">
      <label className="tf-search">
        <img src={a.tfSearch} alt="" width={16} height={17} />
        <input type="search" placeholder="Suchen" aria-label={`${section.title} durchsuchen`} value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="tf-searchbox-body">
        <span className="tf-group">Ausgewählt</span>
        <div className="tf-opts">
          {alle}
          {picked.map(option)}
        </div>
        <span className="tf-rule" aria-hidden />
        {groups.map((group) => {
          const values = group.values.filter(hit);
          return values.length ? (
            <div key={group.label} className="tf-group-block">
              {group.label ? <span className="tf-group">{group.label}</span> : null}
              <div className="tf-opts">{values.map(option)}</div>
            </div>
          ) : null;
        })}
      </div>
    </div>
  );
}

/** The "Benutzerdefinierte Filter" dialog (Figma 8793:163974 / 8793:164106): two conditions joined by Und / Oder. */
function CustomDialog({ name, value, onApply, onClose }: { name: string; value?: Custom; onApply: (c: Custom | undefined) => void; onClose: () => void }) {
  const [c, setC] = useState<Custom>(value ?? { op1: "", v1: "", join: "und", op2: "", v2: "" });
  useEffect(() => {
    const esc = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  const cond = (opKey: "op1" | "op2", vKey: "v1" | "v2") => (
    <>
      <select className="text-field" aria-label="Bedingung" value={c[opKey]} onChange={(event) => setC({ ...c, [opKey]: event.target.value as Op | "" })}>
        <option value="">Bitte auswählen</option>
        {TEXT_OPS.map((o) => (
          <option key={o.id} value={o.id}>
            {o.dialog}
          </option>
        ))}
      </select>
      <input className="text-field" placeholder="Eingabe..." aria-label="Eingabe" value={c[vKey]} onChange={(event) => setC({ ...c, [vKey]: event.target.value })} />
    </>
  );
  return createPortal(
    <div className="tf-dialog-scrim" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="tf-dialog" role="dialog" aria-modal="true" aria-label="Benutzerdefinierte Filter">
        <header>
          Benutzerdefinierte Filter
          <button type="button" className="tf-dialog-x" aria-label="Schließen" onClick={onClose}>
            <img src={a.iconCloseDark} alt="" width={12} height={12} />
          </button>
        </header>
        <div className="tf-dialog-body">
          <strong>{name}</strong>
          {cond("op1", "v1")}
          <div className="tf-join" role="radiogroup" aria-label="Verknüpfung">
            <Radio on={c.join === "und"} label="Und" onPick={() => setC({ ...c, join: "und" })} />
            <Radio on={c.join === "oder"} label="Oder" onPick={() => setC({ ...c, join: "oder" })} />
          </div>
          {cond("op2", "v2")}
        </div>
        <footer>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" onClick={() => onApply(customSet(c) ? c : undefined)}>
            Filter anwenden
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Header filter button + panel of one column. Changes are a draft until Speichern; Zurücksetzen clears the column
 * (and its sort) at once.
 */
export function TableFilterButton<Row>({
  colKey,
  label,
  sections,
  values,
  sort,
  baseIndex,
  onSave,
}: {
  colKey: string;
  label: string;
  sections: PanelSection<Row>[];
  values: PanelValues | undefined;
  sort: SortState;
  /** This column holds the table's base order (first sort section): shown as chosen while no sort is set. */
  baseIndex?: number;
  onSave: (values: PanelValues, sort: SortState | "keep") => void;
}) {
  const [pos, setPos] = useState<{ top: number; left: number; max: number } | null>(null);
  const [draft, setDraft] = useState<PanelValues>({});
  const [draftSort, setDraftSort] = useState<SortState | "keep">("keep");
  const [dialog, setDialog] = useState<number | null>(null);
  const pop = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const count = panelCount(sections, values);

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
      if (dialog !== null) return;
      const t = event.target as Node;
      if (!pop.current?.contains(t) && !button.current?.contains(t)) setPos(null);
    };
    const esc = (event: KeyboardEvent) => event.key === "Escape" && dialog === null && setPos(null);
    const move = () => place();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", move);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", move);
    };
  }, [pos, dialog]);

  const set = (i: number, v: SectionValue) => setDraft((d) => ({ ...d, [i]: v }));
  const sortShown = (i: number) => {
    const s = draftSort === "keep" ? sort : draftSort;
    if (!s) return baseIndex === i ? "asc" : null;
    return s.key === colKey && s.index === i ? s.dir : null;
  };
  const draftCount = panelCount(sections, draft);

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
          setDraft(values ?? {});
          setDraftSort("keep");
          place();
        }}
      >
        <img src={a.colFilter} alt="" width={34} height={34} />
        <Count n={count} />
      </button>
      {pos
        ? createPortal(
            <div className="tf-pop" ref={pop} role="dialog" aria-label={`${label} filtern`} style={{ top: pos.top, left: pos.left, maxHeight: pos.max }}>
              <div className="tf-body">
                {sections.map((section, i) => {
                  if (section.kind === "sort") {
                    const dir = sortShown(i);
                    return (
                      <section className="tf-sec" key={i}>
                        <h4>{section.title}</h4>
                        <div className="tf-opts" role="radiogroup" aria-label={section.title}>
                          <Radio on={dir === "asc"} icon={a.tfSortAsc} label={section.asc} onPick={() => setDraftSort({ key: colKey, index: i, dir: "asc" })} />
                          <Radio on={dir === "desc"} icon={a.tfSortDesc} label={section.desc} onPick={() => setDraftSort({ key: colKey, index: i, dir: "desc" })} />
                        </div>
                      </section>
                    );
                  }
                  const n = panelCount([section], { 0: draft[i] });
                  if (section.kind === "checks") {
                    return (
                      <section className="tf-sec" key={i}>
                        <h4>
                          {section.title}
                          <Count n={n} />
                        </h4>
                        <ChecksList section={section} picked={(draft[i] as string[] | undefined) ?? []} onChange={(next) => set(i, next)} />
                      </section>
                    );
                  }
                  if (section.kind === "radio") {
                    const v = (draft[i] as string | undefined) ?? "";
                    return (
                      <section className="tf-sec" key={i}>
                        <h4>
                          {section.title}
                          <Count n={n} />
                        </h4>
                        <div className="tf-opts" role="radiogroup" aria-label={section.title}>
                          {section.options.map((o, k) => (
                            <Radio key={o.value} on={k === 0 ? !v || v === o.value : v === o.value} label={o.label} icon={o.icon} node={o.node} onPick={() => set(i, k === 0 ? undefined : o.value)} />
                          ))}
                        </div>
                      </section>
                    );
                  }
                  if (section.kind === "text") {
                    const t = (draft[i] as TextValue | undefined) ?? { op: "", value: "" };
                    const customOn = customSet(t.custom);
                    return (
                      <section className="tf-sec" key={i}>
                        <h4>
                          {section.title}
                          <Count n={t.op && t.value.trim() ? 1 : 0} />
                        </h4>
                        <div className="tf-opts" role="radiogroup" aria-label={section.title}>
                          <Radio on={!t.op} label="Alle" onPick={() => set(i, { ...t, op: "", value: "" })} />
                          {TEXT_OPS.map((o) => (
                            <div key={o.id} className="tf-op-wrap">
                              <Radio on={t.op === o.id} label={o.label} onPick={() => set(i, { ...t, op: o.id })} />
                              {t.op === o.id ? (
                                <label className="tf-eingabe">
                                  Eingabe:
                                  <input className="text-field" autoFocus value={t.value} onChange={(event) => set(i, { ...t, value: event.target.value })} />
                                </label>
                              ) : null}
                            </div>
                          ))}
                        </div>
                        <button type="button" className="tf-custom-btn" onClick={() => setDialog(i)}>
                          Benutzerdefinierte Filter
                          <Count n={customOn ? 1 : 0} />
                        </button>
                        {dialog === i ? (
                          <CustomDialog
                            name={label}
                            value={t.custom}
                            onClose={() => setDialog(null)}
                            onApply={(c) => {
                              set(i, { ...t, custom: c });
                              setDialog(null);
                            }}
                          />
                        ) : null}
                      </section>
                    );
                  }
                  const d = (draft[i] as DateValue | undefined) ?? { custom: false, from: "", to: "" };
                  return (
                    <section className="tf-sec" key={i}>
                      <h4>
                        {section.title}
                        <Count n={n} />
                      </h4>
                      <div className="tf-opts" role="radiogroup" aria-label={section.title}>
                        <Radio on={!d.custom} label="Alle" onPick={() => set(i, { ...d, custom: false })} />
                        <Radio on={d.custom} label="Benutzerdefiniert" onPick={() => set(i, { ...d, custom: true })} />
                      </div>
                      <DateBoxes label="Von" value={d.from} onChange={(iso) => set(i, { ...d, custom: true, from: iso })} />
                      <DateBoxes label="Bis" value={d.to} onChange={(iso) => set(i, { ...d, custom: true, to: iso })} />
                    </section>
                  );
                })}
              </div>
              <footer className="tf-foot">
                <button
                  type="button"
                  className="tf-reset"
                  onClick={() => {
                    onSave({}, sort && sort.key === colKey ? null : "keep");
                    setPos(null);
                  }}
                >
                  Zurücksetzen
                </button>
                <button
                  type="button"
                  className="tf-save"
                  onClick={() => {
                    onSave(draft, draftSort);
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

/** Values of a column, memo-friendly helper for callers that build option lists from the rows. */
export function useOptions<Row>(rows: Row[], pick: (row: Row) => string | string[]) {
  return useMemo(() => {
    const set = new Set<string>();
    rows.forEach((row) => {
      const v = pick(row);
      (Array.isArray(v) ? v : [v]).forEach((x) => x && set.add(x));
    });
    return [...set].sort((x, y) => x.localeCompare(y, "de"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
}
