import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ViewerBar } from "../documents";
import * as a from "../assets/index";
import { ContextMenu, Icon, type ContextItem } from "../ui";
import { docMetaLine, type Block, type Card, type Empty, type Row, type Value } from "./stammdaten";
import { FILE_PARTNERS, type PartnerId } from "./partners";
import { useWorkflow } from "../workflow";

/**
 * Open-in-tab on a contact person (Figma 22720:174995): opens that partner's own file. Hidden when the
 * person has no file in Wino yet.
 */
function PersonOpen({ name }: { name: string }) {
  const { openPartner, extraPartners } = useWorkflow();
  const key = name.trim().toLowerCase();
  const target = [...Object.values(FILE_PARTNERS), ...extraPartners].find((entry) => entry.name.toLowerCase() === key);
  if (!target) return null;
  return (
    <button
      type="button"
      className="pp-person-open"
      aria-label={`${target.name} öffnen`}
      title={`${target.name} öffnen`}
      onClick={(event) => {
        event.stopPropagation();
        openPartner(target.id as PartnerId);
      }}
    >
      <img src={a.openTab} alt="" />
    </button>
  );
}

/** Open icon of a person block that points at a Mitarbeiter profile: opens it as its own tab. */
function MitarbeiterOpen({ slug, name }: { slug: string; name: string }) {
  const { openMitarbeiter } = useWorkflow();
  return (
    <button
      type="button"
      className="pp-person-open"
      aria-label={`Mitarbeiterprofil von ${name} im Tab öffnen`}
      title="Mitarbeiterprofil im Tab öffnen"
      onClick={(event) => {
        event.stopPropagation();
        openMitarbeiter(slug);
      }}
    >
      <img src={a.openTab} alt="" />
    </button>
  );
}

/** Row labels as the card shows them; the stored label stays short. */
const ROW_LABEL: Record<string, string> = { Webseite: "Website & Social Media" };

function valueKey(value: Value) {
  if (typeof value === "string") return value;
  if (value.kind === "entity") return `${value.tag}|${value.name}|${value.sub}`;
  if (value.kind === "person") return value.name;
  return value.text;
}

function chipClass(tag: string) {
  if (tag === "Kunde") return "chip kunde";
  if (tag === "Einfache Person") return "chip einfach";
  return "chip";
}

/**
 * Long values (mail addresses, links) wrap inside the card instead of running out of it: a break is offered
 * after "@" and after dots, and as a last resort anywhere (see .pp-val-text). Nothing is cut off.
 */
function breakable(text: string) {
  if (!/[@.]/.test(text) || text.length < 24 || /\s/.test(text)) return <span className="pp-val-text">{text}</span>;
  const parts = text.split(/(?<=[@.])/);
  return (
    <span className="pp-val-text">
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 ? <wbr /> : null}
        </span>
      ))}
    </span>
  );
}

type FileVal = Extract<Value, { kind: "file" }>;

/** A document on a card: clicking it opens the document preview (never a route or another file). */
function FileValue({ value, className }: { value: FileVal; className: string }) {
  const [open, setOpen] = useState(false);
  // Graphic_PDF with its red "PDF" label (a.pdf is only the blank sheet).
  const glyph = value.type === "jpg" ? a.jpg : a.kmPdf;
  const meta = docMetaLine(value);
  return (
    <>
      <button
        type="button"
        className={`${className} file`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
      >
        <img src={glyph} alt="" width={17} height={20} />
        {meta ? (
          <span className="pp-file-copy">
            {value.text}
            <small>{meta}</small>
          </span>
        ) : (
          value.text
        )}
      </button>
      {open ? <FilePreview value={value} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Document preview modal: title bar, viewer bar with zoom, Typ / Gültigkeit / Aussteller, the pages. */
export function FilePreview({ value, onClose, placeholder }: { value: FileVal; onClose: () => void; placeholder?: boolean }) {
  const [zoom, setZoom] = useState(100);
  const meta = docMetaLine(value);
  const pages = value.type === "jpg" ? [a.docPage1] : [a.docPage1, a.docPage2];
  return createPortal(
    <div className="umw-modal file-preview" role="dialog" aria-label={value.text}>
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body file-preview-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">{value.docTyp || "Dokument"}</span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="file-preview-content">
          {value.docTyp || meta ? (
            <p className="file-preview-meta">
              {value.docTyp ? <span className="chip">{value.docTyp}</span> : null}
              {meta}
            </p>
          ) : null}
          {placeholder ? (
            // Placeholder only: a file icon and a note that the file's preview would show here.
            <div className="file-preview-placeholder">
              <img src={value.type === "jpg" ? a.jpg : a.pdf} alt="" width={56} height={66} />
              <strong>{value.text}</strong>
              <span>Hier wird die Vorschau der Datei angezeigt.</span>
            </div>
          ) : (
          <div className="pdf-frame">
            <ViewerBar fileName={value.text} zoom={zoom} onZoom={setZoom} />
            <div className="pdf-pages file-preview-pages">
              {pages.map((page, index) => (
                <div className="pdf-page" key={index} style={{ width: `${zoom}%` }}>
                  <img src={page} alt={`Seite ${index + 1}`} />
                </div>
              ))}
            </div>
          </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ValueCell({ value, className }: { value: Value; className?: string }) {
  const cls = ["pp-val", className].filter(Boolean).join(" ");

  if (typeof value === "string") return <span className={cls}>{breakable(value)}</span>;

  if (value.kind === "link") {
    return (
      <a className={`${cls} link`} href="#daten">
        {value.icon ? <img src={value.icon} alt="" width={18} height={18} /> : null}
        <span>{value.text}</span>
      </a>
    );
  }

  if (value.kind === "flag") {
    return (
      <span className={cls}>
        <span className="pp-flag at" aria-hidden="true" />
        {value.text}
      </span>
    );
  }

  if (value.kind === "person") {
    // The small team avatar of the lists (Kundenberater, Mitarbeiter): photo, else the partner glyph.
    return (
      <span className={`${cls} pp-person-val`}>
        <span className="emp-avatar">
          <img src={value.photo || a.clientBlank} alt="" />
        </span>
        {value.name}
      </span>
    );
  }

  if (value.kind === "file") return <FileValue value={value} className={cls} />;

  return (
    <span className={className ? `${className} pp-entity` : "pp-entity"}>
      <span className="pp-entity-copy">
        {value.tag ? <span className={chipClass(value.tag)}>{value.tag}</span> : null}
        <strong>{value.name}</strong>
        <small>{value.sub}</small>
      </span>
      <Icon src={a.openTab} size={18} />
    </span>
  );
}

function DiffValue({
  now,
  was,
  change,
}: {
  now?: Value;
  was?: Value;
  change?: "added" | "changed" | "removed";
}) {
  if (change === "removed" && was !== undefined) return <ValueCell value={was} className="was" />;
  if (!change || change === "added" || was === undefined) {
    return now !== undefined ? <ValueCell value={now} className={change === "added" ? "now" : undefined} /> : null;
  }

  return (
    <span className="pp-val-diff">
      <ValueCell value={was} className="was" />
      <Icon src={a.arrowRight} size={14} />
      {now !== undefined ? <ValueCell value={now} className="now" /> : null}
    </span>
  );
}

/** Copies a phone number, mail address etc. to the clipboard; shows a tick for a moment. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <button
      type="button"
      className={copied ? "pp-row-note pp-row-copy copied" : "pp-row-note pp-row-copy"}
      aria-label={`${label} kopieren`}
      title={copied ? "Kopiert" : "Kopieren"}
      onClick={(event) => {
        event.stopPropagation();
        void navigator.clipboard?.writeText(value).catch(() => undefined);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1400);
      }}
    >
      <img src={copied ? a.tick : a.hnCopy} alt="" width={copied ? 12 : 18} height={copied ? 12 : 18} />
    </button>
  );
}

function RowLine({
  row,
  was,
  change,
}: {
  row: Row;
  was?: Value;
  change?: "added" | "changed" | "removed";
}) {
  return (
    <div className={`pp-row${change ? ` ${change}` : ""}`}>
      <span className="pp-label">
        {/* Intrinsic size, centred in the 18px Figma box – the SVGs are not square. */}
        {row.icon ? (
          <span className="pp-row-icon">
            <img src={row.icon} alt="" />
          </span>
        ) : null}
        {ROW_LABEL[row.label] ?? row.label}
      </span>
      <DiffValue now={row.value} was={was} change={change} />
      {row.action && change !== "removed" ? (
        <>
          <CopyButton value={typeof row.value === "string" ? row.value : "text" in row.value ? row.value.text : ""} label={row.label} />
          <button type="button" className="pp-row-note" aria-label={`Notiz zu ${row.label}`}>
            <img src={a.comment} alt="" width={18} height={18} />
          </button>
        </>
      ) : null}
    </div>
  );
}

function diffRows(current: Row[], previous?: Row[]) {
  if (!previous) return current.map((row) => ({ row }));

  const used = new Set<number>();
  const next: { row: Row; was?: Value; change?: "added" | "changed" | "removed" }[] = current.map((row) => {
    const index = previous.findIndex((entry, i) => !used.has(i) && entry.label === row.label);
    if (index === -1) return { row, change: "added" as const };
    used.add(index);
    const was = previous[index].value;
    if (valueKey(was) === valueKey(row.value)) return { row };
    return { row, was, change: "changed" as const };
  });

  previous.forEach((entry, index) => {
    if (!used.has(index)) next.push({ row: entry, was: entry.value, change: "removed" });
  });

  return next;
}

function RowBlock({
  rows,
  previous,
  caption,
  className,
}: {
  rows: Row[];
  previous?: Row[];
  caption?: string;
  className: string;
}) {
  return (
    <div className={className}>
      {caption ? <span className="pp-caption">{caption}</span> : null}
      {diffRows(rows, previous).map((entry, index) => (
        <RowLine {...entry} key={`${entry.row.label}-${index}`} />
      ))}
    </div>
  );
}

function BlockView({ block, previous }: { block: Block; previous?: Block }) {
  if (block.kind === "rows") {
    return (
      <RowBlock
        className="pp-rows"
        caption={block.caption}
        rows={block.rows}
        previous={previous?.kind === "rows" ? previous.rows : undefined}
      />
    );
  }

  if (block.kind === "person") {
    const was = previous?.kind === "person" ? previous : undefined;
    const changed = Boolean(was && (was.name !== block.name || was.sub !== block.sub || was.tag !== block.tag));
    const body = (
      <div className="pp-person">
        <span className={block.photo ? "pp-person-avatar photo" : "pp-person-avatar"}>
          {block.photo ? (
            <img className="pp-person-photo" src={block.photo} alt="" width={32} height={32} />
          ) : (
            <>
              <img src={a.avatarBg} alt="" width={32} height={32} />
              <img className={block.icon ? "glyph wide" : "glyph"} src={block.icon ?? (block.party === "company" ? a.companyBlank : a.personSmall)} alt="" />
            </>
          )}
        </span>
        <span className="pp-person-copy">
          {block.tag ? <span className={chipClass(block.tag)}>{block.tag}</span> : null}
          {changed && was ? (
            <span className="pp-val-diff stacked">
              <strong className="pp-val was">{was.name}</strong>
              <Icon src={a.arrowRight} size={14} />
              <strong className="pp-val now">{block.name}</strong>
            </span>
          ) : (
            <strong>{block.name}</strong>
          )}
          <small>{block.sub}</small>
        </span>
        {block.static ? null : block.mitarbeiter ? <MitarbeiterOpen slug={block.mitarbeiter} name={block.name} /> : <PersonOpen name={block.name} />}
      </div>
    );
    if (block.caption) {
      return (
        <div className="pp-badge-wrap">
          <span className="pp-caption">{block.caption}</span>
          {body}
        </div>
      );
    }
    // Several profiles under one caption: the faded stroke between them.
    if (block.divider) {
      return (
        <div className="pp-person-next">
          <span className="pp-fade-rule" aria-hidden />
          {body}
        </div>
      );
    }
    return body;
  }

  if (block.kind === "badge") {
    const pill = (
      <div className="pp-badge">
        <span className="pp-badge-icon">
          <Icon src={block.icon} size={18} />
        </span>
        <span className="pp-badge-copy">
          {block.caption && !block.above ? <small>{block.caption}</small> : null}
          {block.text}
        </span>
        {block.open ? <Icon src={a.openTab} size={18} /> : null}
      </div>
    );
    if (block.above && block.caption) {
      return (
        <div className="pp-badge-wrap">
          <span className="pp-caption">{block.caption}</span>
          {pill}
        </div>
      );
    }
    return pill;
  }

  if (block.kind === "usage") {
    return (
      <div className="pp-usage">
        <header>
          <span className="pp-badge-icon">
            <Icon src={block.icon} size={18} />
          </span>
          <span className="pp-badge-copy">
            <small>{block.caption}</small>
            {block.text}
          </span>
          <Icon src={a.info} size={18} />
        </header>
        <RowBlock
          className="pp-rows"
          rows={block.rows}
          previous={previous?.kind === "usage" ? previous.rows : undefined}
        />
      </div>
    );
  }

  if (block.kind === "group") {
    return (
      <div className="pp-group">
        {block.caption ? <span className="pp-caption">{block.caption}</span> : null}
        <div className="pp-group-body">
          {diffRows(block.rows, previous?.kind === "group" ? previous.rows : undefined).map((entry, index) => (
            <RowLine {...entry} key={`${entry.row.label}-${index}`} />
          ))}
          {block.note ? (
            <div className="pp-note">
              <small>{block.note.caption}</small>
              <p>{block.note.text}</p>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (block.kind === "chips") {
    return (
      <div className="pp-note pp-chips">
        <small>{block.caption}</small>
        {block.items.length ? (
          <div className="ma-card-komp">
            {block.items.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        ) : (
          <p>–</p>
        )}
      </div>
    );
  }

  if (block.kind === "note") {
    const was = previous?.kind === "note" ? previous.text : undefined;
    const changed = was !== undefined && was !== block.text;
    return (
      <div className="pp-note">
        <small>{block.caption}</small>
        {changed ? (
          <p className="pp-val-diff stacked">
            <span className="pp-val was">{was}</span>
            <Icon src={a.arrowRight} size={14} />
            <span className="pp-val now">{block.text}</span>
          </p>
        ) : (
          <p>{block.text}</p>
        )}
      </div>
    );
  }

  return (
    <div className="pp-files">
      <span className="pp-caption">{block.caption}</span>
      <RowBlock
        className="pp-rows"
        rows={block.rows}
        previous={previous?.kind === "files" ? previous.rows : undefined}
      />
    </div>
  );
}

/**
 * Empty-state pattern (Figma 21755:28744): in a Stammdaten workflow the form is already open on the left, so the
 * empty Wino panel's link and "+" pill only lead into it.
 */
export function focusForm() {
  const field = document.querySelector<HTMLElement>(".sw-form input:not([readonly]):not([type=file]), .sw-form select, .sw-form textarea");
  field?.scrollIntoView({ block: "center", behavior: "smooth" });
  field?.focus({ preventScroll: true });
}

/* Empty-state glyph: icons come with different viewBoxes (18, 24, 40 …), so scaled up to 54px their strokes
   would differ (an 18px icon gets 3px lines). Every stroke is drawn 1.25px on screen instead
   (non-scaling-stroke injected into the SVG), as in Figma. */
const thinCache = new Map<string, string>();

function thinSvg(text: string, stroke: number) {
  const style = `<style>*{vector-effect:non-scaling-stroke;stroke-width:${stroke}px}</style>`;
  return "data:image/svg+xml," + encodeURIComponent(text.replace(/<svg([^>]*)>/, (m) => m + style));
}

/** An icon drawn with one fixed line width whatever its size or source viewBox (empty states, Profil section heads). */
export function ThinIcon({ src, size, stroke = 1.25, glyph }: { src: string; size: number; stroke?: number; glyph?: number }) {
  const key = `${stroke}|${src}`;
  const [out, setOut] = useState(() => {
    if (thinCache.has(key)) return thinCache.get(key)!;
    if (src.startsWith("data:image/svg+xml,")) {
      const done = thinSvg(decodeURIComponent(src.slice("data:image/svg+xml,".length)), stroke);
      thinCache.set(key, done);
      return done;
    }
    // Vite inlines some SVGs as base64 instead.
    if (src.startsWith("data:image/svg+xml;base64,")) {
      const done = thinSvg(new TextDecoder().decode(Uint8Array.from(atob(src.slice("data:image/svg+xml;base64,".length)), (c) => c.charCodeAt(0))), stroke);
      thinCache.set(key, done);
      return done;
    }
    return src;
  });
  useEffect(() => {
    if (thinCache.has(key) || src.startsWith("data:") || !/\.svg(\?|$)/.test(src)) return;
    let live = true;
    fetch(src)
      .then((r) => r.text())
      .then((text) => {
        const done = thinSvg(text, stroke);
        thinCache.set(key, done);
        if (live) setOut(done);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [src, key, stroke]);
  // `glyph`: scale and centre the drawn shape to this size, so icons whose art fills a different part of the box match.
  const [fit, setFit] = useState<string | undefined>(() => (glyph ? fitCache.get(out) : undefined));
  useEffect(() => {
    if (!glyph) return;
    if (fitCache.has(out)) return setFit(fitCache.get(out));
    let live = true;
    const img = new Image();
    img.src = out;
    img
      .decode()
      .then(() => {
        const n = 128;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = n;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, n, n);
        const data = ctx.getImageData(0, 0, n, n).data;
        let x0 = n, y0 = n, x1 = -1, y1 = -1;
        for (let i = 0; i < n * n; i++) {
          if (data[i * 4 + 3] < 40) continue;
          const x = i % n, y = (i / n) | 0;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
        if (x1 < 0 || !out.startsWith("data:image/svg+xml,")) return;
        // Rewrite the viewBox around the drawn shape: the line width stays fixed (non-scaling stroke), only the shape scales.
        const text = decodeURIComponent(out.slice("data:image/svg+xml,".length));
        const vb = /viewBox=["']([^"']+)["']/.exec(text)?.[1].trim().split(/[\s,]+/).map(Number);
        const wAttr = Number(/<svg[^>]*\swidth=["']([\d.]+)/.exec(text)?.[1]);
        const hAttr = Number(/<svg[^>]*\sheight=["']([\d.]+)/.exec(text)?.[1]);
        const [vx, vy, vw, vh] = vb && vb.length === 4 ? vb : [0, 0, wAttr || 24, hAttr || 24];
        const cx = vx + (((x0 + x1 + 1) / 2) / n) * vw, cy = vy + (((y0 + y1 + 1) / 2) / n) * vh;
        const span = Math.max(((x1 - x0 + 1) / n) * vw, ((y1 - y0 + 1) / n) * vh) * (size / glyph);
        const box = `${(cx - span / 2).toFixed(3)} ${(cy - span / 2).toFixed(3)} ${span.toFixed(3)} ${span.toFixed(3)}`;
        let svg = text.replace(/<svg([^>]*)>/, (_m, attrs: string) => `<svg${attrs.replace(/\s(viewBox|width|height|preserveAspectRatio)=["'][^"']*["']/g, "")} width="${size}" height="${size}" viewBox="${box}">`);
        svg = svg.replace(/overflow=["']visible["']/, "");
        const t = "data:image/svg+xml," + encodeURIComponent(svg);
        fitCache.set(out, t);
        if (live) setFit(t);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [out, glyph, size]);
  if (!glyph) return <Icon src={out} size={size} />;
  return (
    <span style={{ display: "inline-flex", flex: "none", opacity: fit ? 1 : 0 }}>
      <Icon src={fit ?? out} size={size} />
    </span>
  );
}

const fitCache = new Map<string, string>();

export function EmptyGlyph({ src }: { src: string }) {
  return <ThinIcon src={src} size={40} />;
}

function EmptyCard({ empty, onAdd }: { empty: Empty; onAdd?: () => void }) {
  return (
    <article className="pp-card empty">
      <div className="pp-empty-art">
        <span className="plate p3" />
        <span className="plate p2" />
        <span className="plate p1" />
        <span className="orb">
          <EmptyGlyph src={empty.icon} />
        </span>
      </div>
      <strong>{empty.title}</strong>
      <p>
        {empty.lead ? `${empty.lead} ` : null}
        {onAdd ? (
          <button type="button" className="pp-empty-link" onClick={onAdd}>
            {empty.link}
          </button>
        ) : (
          <a href="#anlegen">{empty.link}</a>
        )}
        {empty.lead ? "." : null}
      </p>
    </article>
  );
}

export function DataCard({
  card,
  selected,
  onSelect,
  onEdit,
  onDelete,
  onAdd,
  full,
  headerExtra,
  menuItems = [],
  deleteLabel = "Löschen",
  deleteIcon = a.trash,
  className: extraClass,
  kicker,
}: {
  card: Card;
  /** Extra class on the card (e.g. `winmakler`: the yellow "Vereinbarungen aus Winmakler" cards). */
  className?: string;
  /** A line above the card title (e.g. the info line "Vereinbarungen aus Winmakler"). */
  kicker?: ReactNode;
  selected?: boolean;
  onSelect?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onAdd?: () => void;
  full?: boolean;
  headerExtra?: ReactNode;
  /** Extra actions for the ⋮ menu (e.g. status changes), listed before Editieren / Löschen. */
  menuItems?: ContextItem[];
  deleteLabel?: string;
  deleteIcon?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  if (card.empty) return <EmptyCard empty={card.empty} onAdd={onAdd} />;

  const previous = card.previous;
  const titleChanged = Boolean(previous?.title && previous.title !== card.title);
  const clamp = Boolean(card.clampTo) && !full && !expanded;
  const className = [
    "pp-card",
    clamp ? "clamped" : "",
    selected ? "selected" : "",
    card.draft ? "draft" : "",
    extraClass ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <article className={className} onClick={onSelect}>
      {/* Figma 21745:244614: the card shape (notch top right, #E2E7EC outline, light-blue top tint) drawn behind. */}
      <span className="pp-card-shape" aria-hidden="true" />
      {kicker ? <div className="pp-card-kicker">{kicker}</div> : null}
      <header className="pp-card-head">
        <span className="pp-card-title">
          {card.icon ? <Icon src={card.icon} size={22} /> : null}
          {titleChanged ? (
            <span className="pp-val-diff">
              <span className="pp-val was">{previous?.title}</span>
              <Icon src={a.arrowRight} size={14} />
              <span className="pp-val now">{card.title}</span>
            </span>
          ) : (
            card.title
          )}
          {card.draft ? <span className="chip draft">Entwurf</span> : null}
        </span>
        <span className="pp-card-actions">
          {headerExtra}
          {onEdit || onDelete || menuItems.length > 0 ? (
            <ContextMenu
              items={[
                ...menuItems,
                ...(onEdit ? [{ label: "Editieren", icon: a.menuEdit, onSelect: onEdit }] : []),
                ...(onDelete
                  ? [{ label: deleteLabel, icon: deleteIcon, danger: true, onSelect: onDelete }]
                  : []),
              ]}
            />
          ) : (
            <span className="pp-card-menu" aria-hidden="true">
              <img src={a.contextMenu} alt="" width={18} height={18} />
            </span>
          )}
        </span>
      </header>

      {/* Clamped: the card keeps its height, the body stops above the "Alle Daten anzeigen" footer. */}
      <div className="pp-card-body" style={clamp && card.clampTo ? { maxHeight: card.clampTo - 150 } : undefined}>
        {(card.blocks ?? []).map((block, index) => (
          <BlockView block={block} previous={previous?.blocks?.[index]} key={index} />
        ))}
      </div>

      {card.clampTo && !full ? (
        <footer className={clamp ? "pp-card-more" : "pp-card-more open"}>
          {/* Opens the whole card in place (it does not start the card's workflow). */}
          <a
            href="#daten"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setExpanded((value) => !value);
            }}
          >
            {clamp ? "Alle Daten anzeigen" : "Weniger anzeigen"}
          </a>
        </footer>
      ) : null}
    </article>
  );
}
