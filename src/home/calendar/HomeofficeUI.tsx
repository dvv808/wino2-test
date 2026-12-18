import { useEffect, useId, useRef, useState } from "react";
import * as a from "../../assets/index";
import { Icon } from "../../ui";
import { MONTHS, addDays, duration, hhmm, parseIso } from "./calendarData";
import { MiniMonth } from "./MiniMonth";
import type { Arbeitszeiten } from "./arbeitszeit";
import { arbeitszeitHit, openHomeofficeBlocks } from "./overlap";
import {
  GENEHMIGER,
  STATUS_TEXT,
  blockedReason,
  nextBlock,
  parseTime,
  sollzeit,
  total,
  fieldErrors,
  type FieldErrors,
  type HomeofficeAntrag,
  type HomeofficeBlock,
  type HomeofficeStatus,
} from "./homeoffice";

const WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

/** "Montag, 11. Mai, 2027" (modal) and "Montag, 11. Mai 2027" (popover), as in Figma. */
const longDate = (day: string, comma = true) => {
  const d = parseIso(day);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}${comma ? "," : ""} ${d.getFullYear()}`;
};

/** Closes a popover on a click outside of it or on Escape. */
export function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

/** Beginn / Ende: typed freely ("8", "830", "8:30"), shown as 08:30 once the field is left. */
export type ErrorItem = { key: string; field?: "start" | "end"; label: string; text: string; /** Day of the block (to bring a hidden week into view). */ day?: string };

/** Rows of one block for the ErrorBar: one per field message, the same message once (e.g. an overlap on both). */
export function fieldItems(key: string, label: string, errors: FieldErrors | undefined, day?: string): ErrorItem[] {
  if (!errors) return [];
  const items: ErrorItem[] = [];
  if (errors.start) items.push({ key, field: "start", label, text: errors.start, day });
  if (errors.end && errors.end !== errors.start) items.push({ key, field: "end", label, text: errors.end, day });
  return items;
}

/**
 * Every error of the modal in one card above the footer (Figma Wino 23315:616657): warning disc, "<Tag>:" in bold,
 * the message beside it. The blocks themselves only get the red outline, so the week grid keeps its rows. The same
 * message of one day shows once; a click scrolls to the block and focuses the field.
 */
/** Hovering a row of the error / info card marks its block(s) in the week grid ("hl" red, "hl-info" grey). */
export function markBlocks(keys: string[], cls: "hl" | "hl-info", on: boolean, field: "start" | "end" = "start") {
  // Only one tooltip at a time: a field still focused from an earlier row click loses focus (its tooltip closes).
  const active = document.activeElement;
  if (on && active instanceof HTMLInputElement && active.closest(".kal-hom-input")) {
    const label = field === "end" ? "Ende" : "Beginn";
    const own = keys.some((key) => active.closest(`[data-block="${CSS.escape(key)}"]`)) && active.getAttribute("aria-label") === label;
    if (!own) active.blur();
  }
  for (const key of keys) {
    if (!key) continue;
    const block = document.querySelector(`[data-block="${CSS.escape(key)}"]`);
    if (!block) continue;
    block.classList.toggle(cls, on);
    // ...and opens the tooltip of the field the row is about, as if the field were hovered.
    const input = block.querySelector(`input[aria-label="${field === "end" ? "Ende" : "Beginn"}"]`);
    input?.closest(".kal-hom-input")?.classList.toggle("show-tip", on);
  }
}

/** Click on an error / info row: scroll to its block, focus the field (opens its tooltip) and pulse the block. */
export function jumpToBlock(key: string, field: "start" | "end" = "start", cls: "flash" | "flash-info" = "flash") {
  const block = key ? document.querySelector<HTMLElement>(`[data-block="${CSS.escape(key)}"]`) : null;
  if (!block) return;
  block.scrollIntoView({ block: "nearest", behavior: "smooth" });
  block.querySelector<HTMLInputElement>(`input[aria-label="${field === "end" ? "Ende" : "Beginn"}"]`)?.focus({ preventScroll: true });
  // Short pulse on the block so the eye finds it.
  block.classList.remove(cls);
  void block.offsetWidth;
  block.classList.add(cls);
  window.setTimeout(() => block.classList.remove(cls), 1300);
}

/** Row of a block that is not on screen (another week / day): `reveal` brings its day into view first, then the jump. */
export function revealAndJump(
  key: string,
  day: string | undefined,
  reveal: ((day: string) => void) | undefined,
  field: "start" | "end" = "start",
  cls: "flash" | "flash-info" = "flash",
) {
  const there = key && document.querySelector(`[data-block="${CSS.escape(key)}"]`);
  if (there || !day || !reveal) return jumpToBlock(key, field, cls);
  reveal(day);
  window.setTimeout(() => jumpToBlock(key, field, cls), 80);
}

export function ErrorBar({ items, reveal }: { items: ErrorItem[]; reveal?: (day: string) => void }) {
  const rows = items.filter((x, i) => items.findIndex((y) => y.label === x.label && y.text === x.text) === i);
  if (!rows.length) return null;
  const jump = (item: ErrorItem) => revealAndJump(item.key ?? "", item.day, reveal, item.field, "flash");
  return (
    // Polite: read out once the user pauses, not on every change (role="alert" would interrupt while typing).
    <div className="kal-hom-errors" aria-live="polite">
      <img src={a.warningCircle} alt="" width={24} height={24} />
      <ul>
        {rows.map((item) => (
          <li key={item.label + item.text}>
            <button
              type="button"
              onClick={() => jump(item)}
              onMouseEnter={() => markBlocks([item.key ?? ""], "hl", true, item.field)}
              onMouseLeave={() => markBlocks([item.key ?? ""], "hl", false, item.field)}
              onFocus={() => markBlocks([item.key ?? ""], "hl", true, item.field)}
              onBlur={() => markBlocks([item.key ?? ""], "hl", false, item.field)}
            >
              <b>{item.label}:</b>
              <span>{item.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Grey notification block with the info icon (Figma Wino 23315:616568), e.g. Homeoffice already on these times. */
export function InfoCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="kal-hom-info">
      <img src={a.infoFull} alt="" width={24} height={24} />
      <p>{children}</p>
    </div>
  );
}

export function TimeInput({
  label,
  value,
  onChange,
  locked = false,
  error,
  tip,
  raw,
}: {
  label: string;
  value: number | null;
  /** `raw`: the typed text when it is no valid time (kept in the field, reported as "Ungültige Uhrzeit"). */
  onChange: (v: number | null, raw?: string) => void;
  /** Invalid text of this field (block `bad`), shown instead of an empty field. */
  raw?: string;
  /** Already beantragt: shown, but not editable. */
  locked?: boolean;
  /** Marks the field red; the message shows as a tooltip on hover / focus (never in the block, so the grid keeps its rows). */
  error?: string;
  /** Info tooltip (e.g. Homeoffice on these times), shown on hover when there is no error. */
  tip?: string;
}) {
  const message = error || tip;
  const tipId = useId();
  const [text, setText] = useState(value === null ? (raw ?? "") : hhmm(value));
  useEffect(() => setText(value === null ? (raw ?? "") : hhmm(value)), [value, raw]);
  return (
    <label className="kal-hom-row">
      <span>{label}</span>
      <span className={`kal-hom-input${locked ? " locked" : ""}${error ? " invalid" : ""}${message ? " has-tip" : ""}`}>
        {message ? (
          <span className="kal-hom-tip" role="tooltip" id={tipId}>
            {message}
          </span>
        ) : null}
        <input
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? tipId : undefined}
          value={text}
          readOnly={locked}
          tabIndex={locked ? -1 : undefined}
          inputMode="numeric"
          placeholder="--:--"
          aria-label={label}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            const v = parseTime(text);
            const invalid = v === null && text.trim() !== "";
            onChange(v, invalid ? text.trim() : undefined);
            setText(invalid ? text.trim() : v === null ? "" : hhmm(v));
          }}
          onKeyDown={(event) => event.key === "Enter" && (event.target as HTMLInputElement).blur()}
        />
        {text && !locked ? (
          <button
            type="button"
            aria-label={`${label} leeren`}
            onClick={() => {
              setText("");
              onChange(null);
            }}
          >
            <img src={a.iconCloseDark} alt="" width={7} height={7} />
          </button>
        ) : null}
      </span>
    </label>
  );
}

/** The comment of one time block, in a small overlay next to the comment icon. */
export function CommentOverlay({ value, onSave, onClose }: { value: string; onSave: (v: string) => void; onClose: () => void }) {
  const [text, setText] = useState(value);
  const ref = useOutside(true, onClose);
  return (
    <div className="kal-hom-comment" role="dialog" aria-label="Kommentar" ref={ref}>
      <strong>Kommentar</strong>
      <textarea autoFocus rows={4} value={text} placeholder="z. B. Handwerker kommt am Vormittag" onChange={(event) => setText(event.target.value)} />
      <div>
        {value ? (
          <button type="button" className="kal-hom-link danger" onClick={() => onSave("")}>
            Entfernen
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="btn-secondary" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="btn-primary" onClick={() => onSave(text)}>
          Übernehmen
        </button>
      </div>
    </div>
  );
}

const STATUS_SHORT: Record<HomeofficeStatus, string> = { offen: "Beantragt", genehmigt: "Genehmigt", zurueckgesetzt: "Zurückgesetzt" };

/**
 * Homeoffice beantragen (Figma 22647:252180): one day, its time blocks with Beginn / Ende and a comment each,
 * Sollzeit and Istzeit (the sum of the blocks). Saving turns every block into its own open request.
 */
export function HomeofficeModal({
  today,
  start,
  antraege,
  holidays,
  arbeitszeiten = {},
  exact = false,
  editId,
  onClose,
  onSave,
}: {
  today: string;
  start: string;
  /** Bearbeiten of an existing request: open on exactly that day, even if it is already past. */
  exact?: boolean;
  /** Bearbeiten of one beantragt request: that one stays editable, every other Homeoffice of the day is locked. */
  editId?: string;
  antraege: HomeofficeAntrag[];
  holidays: Set<string>;
  /** Erfasste Arbeitszeit: new Homeoffice times replace it where they overlap (shown before saving). */
  arbeitszeiten?: Arbeitszeiten;
  onClose: () => void;
  onSave: (day: string, blocks: HomeofficeBlock[]) => void;
}) {
  // Opens on the first day Homeoffice can be asked for (not on a weekend or holiday).
  const first = useState(() => {
    if (exact) return start;
    for (let i = 0; i < 14; i += 1) if (!blockedReason(addDays(start, i), today, holidays)) return addDays(start, i);
    return start;
  })[0];
  const [day, setDayState] = useState(first);
  const [blocks, setBlocks] = useState<HomeofficeBlock[]>(() => openHomeofficeBlocks(first, antraege, arbeitszeiten[first] ?? []));
  const [comment, setComment] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const [tried, setTried] = useState(false);
  const counter = useRef(0);
  const pickRef = useOutside(pick, () => setPick(false));

  const setDay = (d: string) => {
    setDayState(d);
    setBlocks(openHomeofficeBlocks(d, antraege, arbeitszeiten[d] ?? []));
    setComment(null);
    setTried(false);
  };
  const update = (key: string, patch: Partial<HomeofficeBlock>) => setBlocks((list) => list.map((b) => (b.key === key ? { ...b, ...patch } : b)));
  const blocked = blockedReason(day, today, holidays);
  const errors = fieldErrors(blocks);
  const valid = (!blocked || !blocks.some((b) => !antraege.some((x) => x.id === b.id))) && blocks.length > 0 && Object.keys(errors).length === 0;
  const status = (b: HomeofficeBlock) => antraege.find((x) => x.id === b.id);
  // Homeoffice already beantragt or genehmigt on this day is locked (as Homeoffice in Arbeitszeit, Figma 23315:616750):
  // grey fields, the status as tooltip and in the info card. Only the request opened with Bearbeiten can be changed:
  // saving sends a new request and deletes the old one. Speichern & Beantragen once a time was added, changed or removed.
  const active = (x: HomeofficeAntrag | undefined) => Boolean(x && x.status !== "zurueckgesetzt");
  const isLocked = (b: HomeofficeBlock) => {
    const x = status(b);
    return Boolean(x && !((x.status === "offen" || x.status === "zurueckgesetzt") && x.id === editId));
  };
  // A reset request opened with "neu beantragen" is asked for again on save.
  const reapply = (b: HomeofficeBlock) => Boolean(editId && b.id === editId && status(b)?.status === "zurueckgesetzt");
  const hoText = (x: HomeofficeAntrag) => `Homeoffice: ${hhmm(x.start)}–${hhmm(x.end)} (${STATUS_TEXT[x.status]}).`;
  const changed = (b: HomeofficeBlock) => {
    const x = status(b);
    return Boolean(x && x.status === "offen" && (x.start !== b.start || x.end !== b.end || (x.kommentar ?? "") !== b.kommentar.trim()));
  };
  const removed = antraege.some(
    (x) => x.day === day && (x.status === "offen" || (x.status === "zurueckgesetzt" && x.id === editId)) && !blocks.some((b) => b.id === x.id),
  );
  const added = blocks.some((b) => !status(b));
  const canApply = added || removed || blocks.some(changed) || blocks.some(reapply);
  const weekday = WEEKDAYS[parseIso(day).getDay()];
  // Errors show only once both times are in or after a save attempt (as before), listed in the bar above the footer.
  const shownBlocks = blocks.filter((b) => !blocked || status(b));
  const label = `${weekday.slice(0, 3)}, ${parseIso(day).getDate()} ${MONTHS[parseIso(day).getMonth()]}`;
  const errorItems: ErrorItem[] = [
    ...shownBlocks.flatMap((b) => fieldItems(b.key, label, tried || (b.start !== null && b.end !== null) ? errors[b.key] : undefined)),
    ...(tried && blocks.length === 0 ? [{ key: "", label, text: "Bitte mindestens eine Zeit angeben." }] : []),
  ];
  // Homeoffice already on this day: one row per request in the grey info card under the times.
  const existingHo = shownBlocks.filter((b) => active(status(b)));
  // Erfasste Arbeitszeit the new (not yet beantragt) times would shorten or remove.
  const replacedAz = arbeitszeitHit(
    arbeitszeiten,
    day,
    blocks
      .filter((b) => (!status(b) || reapply(b)) && b.start !== null && b.end !== null && b.end > b.start)
      .map((b) => ({ start: b.start!, end: b.end! })),
  );

  return (
    <div className="prompt-modal" role="dialog" aria-label="Homeoffice">
      <button type="button" className="prompt-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="prompt-body kal-hom">
        <header className="kal-hom-head">
          <span>
            <img src={a.hoDot} alt="" width={11} height={11} /> Homeoffice
          </span>
          <button type="button" aria-label="Schließen" onClick={onClose}>
            <img src={a.iconCloseDark} alt="" width={8} height={8} />
          </button>
        </header>

        <div className="kal-hom-date" ref={pickRef}>
          <button type="button" className="kal-hom-step" aria-label="Voriger Tag" onClick={() => setDay(addDays(day, -1))}>
            <Icon src={a.chevronDark} size={14} className="kal-prev" />
          </button>
          <button type="button" className="kal-hom-step" aria-label="Nächster Tag" onClick={() => setDay(addDays(day, 1))}>
            <Icon src={a.chevronDark} size={14} className="kal-next" />
          </button>
          <button type="button" className="kal-hom-pick" aria-expanded={pick} onClick={() => setPick(!pick)}>
            <img src={a.calendar} alt="" width={23} height={22} />
            {day === today ? "Heute: " : ""}
            {longDate(day)}
            <Icon src={a.chevronDown} size={14} className={pick ? "kal-open" : undefined} />
          </button>
          {pick ? (
            <div className="kal-hom-month">
              <MiniMonth
                day={day}
                today={today}
                onPick={(d) => {
                  setDay(d);
                  setPick(false);
                }}
              />
            </div>
          ) : null}
        </div>

        <div className="kal-hom-main">
          <div className="kal-hom-col">
            <div className="kal-hom-day">
              <strong>
                <i />
                {weekday}
                {day === today ? <small>heute</small> : null}
              </strong>
              <span>
                {parseIso(day).getDate()} {MONTHS[parseIso(day).getMonth()]}
              </span>
            </div>
            <dl className="kal-hom-times">
              <dt>Sollzeit:</dt>
              <dd>{duration(holidays.has(day) ? 0 : sollzeit(day))}</dd>
              <dt>Istzeit:</dt>
              <dd>{duration(blocked ? 0 : total(blocks))}</dd>
            </dl>

            {blocked ? (
              <p className="kal-hom-blocked">
                {blocked}
                {blocks.some((b) => status(b)?.status === "offen") ? " Beantragte Zeiten können noch geändert werden." : ""}
              </p>
            ) : null}
            {blocked && !blocks.some((b) => status(b)) ? null : (
              <>
                {blocks.filter((b) => !blocked || status(b)).map((b) => {
                  const existing = status(b);
                  const locked = isLocked(b);
                  // Locked Homeoffice: grey fields, the status as tooltip on hover / click (no status box in the block).
                  const tip = locked && existing && active(existing) ? hoText(existing) : undefined;
                  const error: FieldErrors | undefined = tried || (b.start !== null && b.end !== null) ? errors[b.key] : undefined;
                  return (
                    <div key={b.key} data-block={b.key} className={`kal-hom-block${error ? " invalid" : ""}${tip ? " on-ho" : ""}`}>
                      <div className="kal-hom-block-head">
                        <strong>Zeit</strong>
                        <span className="kal-hom-comment-wrap">
                          <button
                            type="button"
                            className={`kal-hom-comment-btn${b.kommentar ? " has" : ""}`}
                            disabled={locked}
                            aria-label={b.kommentar ? "Kommentar bearbeiten" : "Kommentar hinzufügen"}
                            title={b.kommentar ? "Kommentar bearbeiten" : "Kommentar hinzufügen"}
                            onClick={() => setComment(comment === b.key ? null : b.key)}
                          >
                            <img src={a.comment} alt="" width={13} height={14} />
                          </button>
                          {comment === b.key ? (
                            <CommentOverlay
                              value={b.kommentar}
                              onClose={() => setComment(null)}
                              onSave={(v) => {
                                update(b.key, { kommentar: v.trim() });
                                setComment(null);
                              }}
                            />
                          ) : null}
                        </span>
                        {/* Beantragt and Genehmigt show their status in the tooltip and the info card instead of a tag. */}
                        {existing && existing.status === "zurueckgesetzt" ? (
                          <em className={`kal-hom-tag ${existing.status}`}>{STATUS_SHORT[existing.status]}</em>
                        ) : null}
                        {locked ? null : (
                        <button
                          type="button"
                          className="kal-hom-remove"
                          aria-label="Zeit entfernen"
                          onClick={() => setBlocks((list) => list.filter((x) => x.key !== b.key))}
                        >
                          <img src={a.iconCloseDark} alt="" width={10} height={10} />
                        </button>
                        )}
                      </div>
                      <TimeInput label="Beginn" value={b.start} raw={b.bad?.start} locked={locked} error={error?.start} tip={tip} onChange={(v, raw) => update(b.key, { start: v, bad: { ...b.bad, start: raw } })} />
                      <TimeInput label="Ende" value={b.end} raw={b.bad?.end} locked={locked} error={error?.end} tip={tip} onChange={(v, raw) => update(b.key, { end: v, bad: { ...b.bad, end: raw } })} />
                      {existing?.status === "offen" && changed(b) ? (
                        <p className="kal-hom-changed">
                          Geändert: wird neu beantragt, der bisherige Antrag ({hhmm(existing.start)}–{hhmm(existing.end)}) wird gelöscht.
                        </p>
                      ) : null}
                    </div>
                  );
                })}
                {blocked ? null : (
                <button
                  type="button"
                  className="kal-hom-add"
                  onClick={() => {
                    counter.current += 1;
                    setBlocks((list) => [...list, nextBlock(list, `n${counter.current}`)]);
                  }}
                >
                  <span aria-hidden>+</span> Zeit hinzufügen
                </button>
                )}
              </>
            )}
          </div>
          {/* Info and error cards scroll with the day (the dialog grows), not pinned above the footer. */}
          {existingHo.length ? (
            <InfoCard>
              {existingHo.map((b) => {
                const x = status(b)!;
                return (
                  <button
                    type="button"
                    className="kal-hom-info-row"
                    key={b.key}
                    onClick={() => jumpToBlock(b.key, "start", "flash-info")}
                    onMouseEnter={() => markBlocks([b.key], "hl-info", true)}
                    onMouseLeave={() => markBlocks([b.key], "hl-info", false)}
                    onFocus={() => markBlocks([b.key], "hl-info", true)}
                    onBlur={() => markBlocks([b.key], "hl-info", false)}
                  >
                    <b>{label}:</b>
                    <span>
                      Homeoffice: {hhmm(x.start)}–{hhmm(x.end)}
                      <br />({STATUS_TEXT[x.status]}).
                    </span>
                  </button>
                );
              })}
            </InfoCard>
          ) : null}
          <ErrorBar items={errorItems} />
        </div>

        {replacedAz.length ? (
          <p className="kal-replace">
            {replacedAz.map((b) => `${hhmm(b.start)}–${hhmm(b.end)}`).join(", ")} {replacedAz.length > 1 ? "bleiben" : "bleibt"} erfasst
            und {replacedAz.length > 1 ? "werden" : "wird"} als Homeoffice beantragt.
          </p>
        ) : null}
        <footer className="kal-hom-foot">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={(!!blocked && added) || !canApply}
            onClick={() => {
              setTried(true);
              // Other reset requests stay locked and are not asked for again.
              if (valid) onSave(day, blocks.filter((b) => status(b)?.status !== "zurueckgesetzt" || reapply(b)));
            }}
          >
            Speichern & Beantragen
          </button>
        </footer>
      </div>
    </div>
  );
}

const STATUS_ICON: Record<HomeofficeStatus, string> = { offen: a.calUrlaubPending, genehmigt: a.calHomeofficeApproved, zurueckgesetzt: a.calUrlaubRejected };

/** Click on a Homeoffice bar in the calendar (Figma 22647:285979): date, time, status, Bearbeiten / Löschen. */
export function HomeofficePopover({
  antrag,
  side,
  up,
  onClose,
  onEdit,
  onDelete,
  onDecide,
  onStatus,
}: {
  antrag: HomeofficeAntrag;
  side: "left" | "right";
  /** Afternoon blocks open upwards, so the popover stays inside the calendar. */
  up: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDecide: (status: "genehmigt" | "zurueckgesetzt") => void;
  /** Click on the status: show the request in Kalender Aktivitäten → Beantragungen. */
  onStatus: () => void;
}) {
  const ref = useOutside(true, onClose);
  const text =
    antrag.status === "offen" ? STATUS_TEXT.offen : antrag.status === "genehmigt"
        ? `Genehmigt von ${antrag.entschiedenVon ?? GENEHMIGER.name}`
        : `Zurückgesetzt von ${antrag.entschiedenVon ?? GENEHMIGER.name}`;
  return (
    <div className={`kal-hop ${side}${up ? " up" : ""}`} role="dialog" aria-label="Homeoffice" ref={ref} onClick={(event) => event.stopPropagation()}>
      <strong className="kal-hop-title">
        <img src={a.hoDot} alt="" width={11} height={11} /> Homeoffice
      </strong>
      <div className="kal-hop-row">
        <img src={a.calendar} alt="" width={20} height={19} />
        <span>
          {longDate(antrag.day, false)}
          <br />
          {hhmm(antrag.start)} - {hhmm(antrag.end)}
        </span>
      </div>
      <button
        type="button"
        className={`kal-hop-row status ${antrag.status}`}
        title="In Beantragungen ansehen"
        onClick={onStatus}
      >
        <img src={STATUS_ICON[antrag.status]} alt="" width={25} height={19} />
        <span>Status: {text}</span>
      </button>
      {antrag.entscheidNotiz ? (
        <div className="kal-hop-row note">
          <img src={a.comment} alt="" width={13} height={14} />
          <span>
            {antrag.entschiedenVon ?? GENEHMIGER.name}: {antrag.entscheidNotiz}
          </span>
        </div>
      ) : null}
      {antrag.kommentar ? (
        <div className="kal-hop-row note">
          <img src={a.comment} alt="" width={13} height={14} />
          <span>{antrag.kommentar}</span>
        </div>
      ) : null}
      <div className="kal-hop-actions">
        <button type="button" className="kal-hop-btn" onClick={onEdit}>
          <img src={a.hoEdit} alt="" width={18} height={18} /> Bearbeiten
        </button>
        <button type="button" className="kal-hop-btn danger" onClick={onDelete}>
          <img src={a.hoDelete} alt="" width={18} height={18} /> Löschen
        </button>
      </div>
      {antrag.status === "offen" ? (
        <div className="kal-hop-demo">
          <span>Simulation Sicht {GENEHMIGER.name}:</span>
          <button type="button" onClick={() => onDecide("genehmigt")}>
            Genehmigen
          </button>
          <button type="button" onClick={() => onDecide("zurueckgesetzt")}>
            Zurücksetzen
          </button>
        </div>
      ) : null}
    </div>
  );
}
