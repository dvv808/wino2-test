import { useEffect, useMemo, useState } from "react";
import * as a from "../assets/index";
import { DmsUpload, useDmsUpload } from "../dms/upload";
import { useDms } from "../dms/store";
import { buildView, type FolderNode } from "../lib/dms/views";
import { FilePreview } from "../person/cards";
import type { UploadContext } from "../types/dms";
import { Icon, useClickOutside } from "../ui";
import type { ChatFile } from "./chatStore";

/**
 * Chat files & emoji (Figma Wino 5936:100325 "File Upload" / "Emoji"). Every upload goes through the one DMS upload
 * (`DmsUpload`, source "kommunikation.chat"): the file is picked there, the chat asks for a unique name
 * (Verschlagwortung) and the Ablageort, then commits it into the DMS with that folder's defaults. "Aus Spaces" picks a
 * document that is already in the DMS. Drag & drop onto the chat starts the same flow.
 */

export const CHAT_UPLOAD: UploadContext = { source: "kommunikation.chat", entityType: null, entityId: null, slot: "chat", knownMetadata: {} };
/** E-Mail attachments (reply box "Datei anfügen", "Ablegen" of a received attachment). */
export const MAIL_UPLOAD: UploadContext = { source: "kommunikation.email", entityType: null, entityId: null, slot: "email", knownMetadata: {} };
/** Larger files fail (Figma "If it somehow fails"). */
export const MAX_BYTES = 20 * 1024 * 1024;

export const isImage = (mime: string, name = "") => /^image\//.test(mime) || /\.(png|jpe?g|gif|webp)$/i.test(name);
const ext = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toUpperCase();
export const fileKind = (f: Pick<ChatFile, "name" | "mime">) => (isImage(f.mime, f.name) ? "Bild" : ext(f.name) || "Datei");
export const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Images get a small preview (a data URL kept with the message in this browser). */
export function imagePreview(file: File): Promise<string | undefined> {
  if (!isImage(file.type, file.name) || file.size > 6 * 1024 * 1024) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 480 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

// ---------------------------------------------------------------- attach menu

/** 📎 → "Datei hochladen:" Hochladen (system picker via the DMS upload) | Aus Spaces. */
export function AttachMenu({ onFiles, onSpaces, onClose, context = CHAT_UPLOAD }: { onFiles: (files: File[]) => void; onSpaces: () => void; onClose: () => void; context?: UploadContext }) {
  const ref = useClickOutside<HTMLDivElement>(true, onClose);
  return (
    <div className="ch-attach-menu" ref={ref} role="menu" aria-label="Datei hochladen">
      <small>Datei hochladen:</small>
      <DmsUpload context={context} className="ch-attach-item" note={false} defer onFiles={onFiles}>
        <Icon src={a.upload} size={22} />
        Hochladen
      </DmsUpload>
      <button type="button" className="ch-attach-item" role="menuitem" onClick={onSpaces}>
        <Icon src={a.folder} size={22} />
        Aus Spaces
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- upload wizard

function Stepper({ step }: { step: 1 | 2 }) {
  return (
    <div className="ch-wiz-steps">
      <span className={step > 1 ? "done" : "on"}>
        <i>{step > 1 ? <img src={a.tick} alt="" /> : "1"}</i>
        Verschlagwortung
      </span>
      <span className="line" />
      <span className={step === 2 ? "on" : ""}>
        <i>2</i>
        Ablageort &amp; Speichern
      </span>
    </div>
  );
}

const baseName = (name: string) => name.replace(/\.[^.]+$/, "");

/**
 * Two steps (Figma "Verschlagwortung" / "Ablageort & Speichern"): a unique name for the file, then the folder in the
 * DMS (Standard view). Hochladen commits the file into the DMS with that folder and hands it to the message box.
 */
export function UploadWizard({ file, onDone, onClose, context = CHAT_UPLOAD }: { file: File; onDone: (f: ChatFile) => void; onClose: () => void; context?: UploadContext }) {
  const { state } = useDms();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(baseName(file.name));
  const [folder, setFolder] = useState<FolderNode | null>(null);
  const [preview, setPreview] = useState(false);
  // The picked folder travels with the upload, so the file stays where the user put it (see `quelleMatches`).
  const { upload, dialog, outcome } = useDmsUpload(folder ? { ...context, folderPath: folder.path } : context, folder?.defaults);
  const finalName = `${name.trim() || baseName(file.name)}${/\.[^.]+$/.exec(file.name)?.[0] ?? ""}`;
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<ChatFile | null>(null);

  // Hand the file to the message only once the DMS really committed it (a "Fehlende Angaben" dialog may come first);
  // the path is where it actually landed (none = Eingang).
  useEffect(() => {
    if (!pending || !outcome.length) return;
    const placed = outcome.find((o) => o.fileName === pending.name);
    onDone({ ...pending, path: placed?.path ?? undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome]);

  const finish = async () => {
    setBusy(true);
    const renamed = new File([file], finalName, { type: file.type });
    setPending({ name: finalName, mime: file.type || "application/octet-stream", size: file.size, preview: await imagePreview(file) });
    upload([renamed]);
  };

  return (
    <div className="wmodal ch-wiz" role="dialog" aria-label="Datei hochladen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="ch-wiz-body">
        <header className="ch-wiz-head">
          <Stepper step={step} />
          <button type="button" className="ch-wiz-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        {step === 1 ? (
          <div className="ch-wiz-name">
            <label>
              Bitte wähle einen eindeutigen Namen für deine Datei.
              <input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && name.trim() && setStep(2)} />
            </label>
            <p className="ch-wiz-note">
              Um sicherzustellen, dass das Wino-Dateisystem übersichtlich und nutzbar bleibt, ist es wichtig, dass jede hochgeladene Datei einen eindeutigen Namen erhält. Dies wird durch eine
              konsequente Verschlagwortung erreicht, die es ermöglicht, Dateien schnell und einfach zu finden.
            </p>
          </div>
        ) : (
          <FolderPick state={state} selected={folder} onSelect={setFolder} />
        )}
        <footer className="ch-wiz-foot">
          <FileChip file={{ name: finalName, mime: file.type, size: file.size }} onView={() => setPreview(true)} />
          <span className="ch-wiz-actions">
            {step === 1 ? (
              <>
                <button type="button" className="btn-secondary" onClick={onClose}>
                  Abbrechen
                </button>
                <button type="button" className="btn-primary" disabled={!name.trim()} onClick={() => setStep(2)}>
                  Weiter
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn-secondary" onClick={() => setStep(1)}>
                  Zurück
                </button>
                <button type="button" className="btn-primary" disabled={!folder || busy} onClick={finish}>
                  Hochladen
                </button>
              </>
            )}
          </span>
        </footer>
      </div>
      {preview ? <FilePreview value={{ kind: "file", text: finalName, type: isImage(file.type, file.name) ? "jpg" : "pdf" } as never} placeholder onClose={() => setPreview(false)} /> : null}
      {dialog}
    </div>
  );
}

/** "Ablageort wählen:" the DMS folder tree (Standard view) with search. */
function FolderPick({ state, selected, onSelect }: { state: ReturnType<typeof useDms>["state"]; selected: FolderNode | null; onSelect: (f: FolderNode) => void }) {
  const roots = useMemo(() => buildView(state, "Standard"), [state]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string[]>(() => roots.slice(0, 1).map((r) => r.key));
  const q = query.trim().toLowerCase();
  const matches = (f: FolderNode): boolean => !q || f.name.toLowerCase().includes(q) || f.children.some(matches);
  const row = (f: FolderNode, depth: number): React.ReactNode => {
    if (!matches(f)) return null;
    const isOpen = Boolean(q) || open.includes(f.key);
    return (
      <div key={f.key}>
        <button
          type="button"
          className={`ch-tree-row${selected?.key === f.key ? " on" : ""}`}
          style={{ paddingLeft: 12 + depth * 20 }}
          onClick={() => {
            onSelect(f);
            if (f.children.length) setOpen((list) => (list.includes(f.key) ? list.filter((k) => k !== f.key) : [...list, f.key]));
          }}
        >
          <span className={f.children.length ? (isOpen ? "ch-tree-caret open" : "ch-tree-caret") : "ch-tree-caret none"}>
            <Icon src={a.chevronDown} size={14} />
          </span>
          <span className="ch-tree-folder" />
          {f.name}
        </button>
        {isOpen ? f.children.map((c) => row(c, depth + 1)) : null}
      </div>
    );
  };
  return (
    <div className="ch-wiz-tree">
      <div className="ch-wiz-tree-head">
        <strong>Ablageort wählen:</strong>
        <label className="ch-search">
          <Icon src={a.searchDark} size={16} />
          <input value={query} placeholder="Suchen..." onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      <div className="ch-tree">{roots.map((r) => row(r, 0))}</div>
      {selected ? <p className="ch-wiz-path">Ablageort: {selected.path.join(" / ")}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------- Aus Spaces

/** Pick a document that is already in the DMS ("Datei auswählen"). */
export function SpacesPicker({ onPick, onClose }: { onPick: (f: ChatFile) => void; onClose: () => void }) {
  const { state } = useDms();
  const roots = useMemo(() => buildView(state, "Standard"), [state]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string[]>(() => roots.slice(0, 1).map((r) => r.key));
  const q = query.trim().toLowerCase();
  const has = (f: FolderNode): boolean => !q || f.docs.some((d) => d.name.toLowerCase().includes(q)) || f.children.some(has);
  const row = (f: FolderNode, depth: number): React.ReactNode => {
    if (!has(f) || (!f.count && !q)) return null;
    const isOpen = Boolean(q) || open.includes(f.key);
    return (
      <div key={f.key}>
        <button type="button" className="ch-tree-row" style={{ paddingLeft: 12 + depth * 20 }} onClick={() => setOpen((list) => (list.includes(f.key) ? list.filter((k) => k !== f.key) : [...list, f.key]))}>
          <span className={isOpen ? "ch-tree-caret open" : "ch-tree-caret"}>
            <Icon src={a.chevronDown} size={14} />
          </span>
          <span className="ch-tree-folder" />
          {f.name}
          <small>{f.count}</small>
        </button>
        {isOpen
          ? [
              ...f.children.map((c) => row(c, depth + 1)),
              ...f.docs
                .filter((d) => !q || d.name.toLowerCase().includes(q))
                .map((d) => {
                  const v = d.versions[d.versions.length - 1];
                  return (
                    <button
                      type="button"
                      key={d.id}
                      className="ch-tree-row doc"
                      style={{ paddingLeft: 12 + (depth + 1) * 20 + 18 }}
                      onClick={() => onPick({ name: v.fileName, mime: v.mime, size: v.size, path: f.path, fromSpaces: true })}
                    >
                      <img src={isImage(v.mime, v.fileName) ? a.jpg : a.pdf} alt="" width={16} height={18} />
                      {v.fileName}
                    </button>
                  );
                }),
            ]
          : null}
      </div>
    );
  };
  return (
    <div className="wmodal ch-wiz" role="dialog" aria-label="Datei auswählen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="ch-wiz-body">
        <header className="ch-wiz-head small">
          <strong>Datei auswählen</strong>
          <button type="button" className="ch-wiz-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="ch-wiz-tree">
          <div className="ch-wiz-tree-head">
            <strong>Aus Spaces:</strong>
            <label className="ch-search">
              <Icon src={a.searchDark} size={16} />
              <input autoFocus value={query} placeholder="Datei suchen..." onChange={(event) => setQuery(event.target.value)} />
            </label>
          </div>
          <div className="ch-tree">{roots.map((r) => row(r, 0))}</div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- file chip / card

/** Small file card (Figma "Fallback"): icon, name, type, "ansehen". */
export function FileChip({ file, onView, onRemove, error }: { file: Pick<ChatFile, "name" | "mime" | "size">; onView?: () => void; onRemove?: () => void; error?: string }) {
  return (
    <span className={error ? "ch-file error" : "ch-file"}>
      <span className="ch-file-ico">
        <img src={isImage(file.mime, file.name) ? a.jpg : a.pdf} alt="" />
      </span>
      <span className="ch-file-copy">
        <strong>{file.name}</strong>
        <span>
          {error ?? `${fileKind(file)} · ${sizeText(file.size)}`}
          {onView && !error ? (
            <button type="button" onClick={onView}>
              ansehen
            </button>
          ) : null}
        </span>
      </span>
      {onRemove ? (
        <button type="button" className="ch-file-x" aria-label={`${file.name} entfernen`} onClick={onRemove}>
          <Icon src={a.iconCloseDark} size={10} />
        </button>
      ) : null}
    </span>
  );
}

/** A file in a message (Figma "Message Preview: File"): image preview on top when there is one, the file card below. */
export function FileCard({ file }: { file: ChatFile }) {
  const [view, setView] = useState(false);
  return (
    <span className="ch-file-card">
      {file.preview ? (
        <button type="button" className="ch-file-thumb" onClick={() => setView(true)} aria-label={`${file.name} ansehen`}>
          <img src={file.preview} alt="" />
        </button>
      ) : null}
      <FileChip file={file} onView={() => setView(true)} />
      {file.path?.length ? <small className="ch-file-path">{file.fromSpaces ? "Aus Spaces" : "Abgelegt"}: {file.path.join(" / ")}</small> : null}
      {view ? (
        file.preview ? (
          <ImageView src={file.preview} name={file.name} onClose={() => setView(false)} />
        ) : (
          <FilePreview value={{ kind: "file", text: file.name, type: "pdf" } as never} onClose={() => setView(false)} />
        )
      ) : null}
    </span>
  );
}

function ImageView({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  useEffect(() => {
    const esc = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="wmodal ch-image-view" role="dialog" aria-label={name}>
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <figure>
        <img src={src} alt={name} />
        <figcaption>{name}</figcaption>
        <button type="button" className="ch-wiz-close" aria-label="Schließen" onClick={onClose}>
          <Icon src={a.iconCloseDark} size={12} />
        </button>
      </figure>
    </div>
  );
}

// ---------------------------------------------------------------- emoji

const EMOJI = "😀 😃 😄 😁 😆 😅 😂 🤣 😍 🥰 😘 😗 😙 😚 🙂 😊 🤩 🤔 😐 😑 😶 🙄 😏 😉 😢 😭 😤 😠 😡 🤯 🥳 😎 👍 👎 👏 🙏 💪 🙌 👋 ✌️ ❤️ 🔥 ✅ ❌ ⭐ 🎉 ☕ 📎".split(" ");

/** "Emoji wählen:" grid (Figma "Add Emoji"); a click adds it at the cursor. */
export function EmojiPicker({ onPick, onClose }: { onPick: (emoji: string) => void; onClose: () => void }) {
  const ref = useClickOutside<HTMLDivElement>(true, onClose);
  return (
    <div className="ch-emoji" ref={ref} role="dialog" aria-label="Emoji wählen">
      <header>
        <small>Emoji wählen:</small>
        <button type="button" className="ch-wiz-close" aria-label="Schließen" onClick={onClose}>
          <Icon src={a.iconCloseDark} size={12} />
        </button>
      </header>
      <div className="ch-emoji-grid">
        {EMOJI.map((e) => (
          <button type="button" key={e} onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(e)}>
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
