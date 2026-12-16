/**
 * Notizbuch (Figma Wino - Concepts 21974:874754): the page behind every Notizen / Notizblock menu point.
 * Side card "Notizbuch / <Besitzer>" with the folders, white panel with "Notizen", Neue Notiz, Suche, Filter;
 * list column (folder pick, Ordner anlegen, Neueste / Älteste / Zuletzt editiert, N Notizen Gesamt, note cards)
 * and the open note (⋮ Editieren, Datei hochladen, Termin verknüpfen, To-Do setzen, Löschen; Reminder setzen).
 * A notebook without notes shows the standard empty state.
 */
import { scopeMatches, type AppScope } from "../person/ScopeBar";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import * as a from "../assets/index";
import { Icon, Snackbar, useClickOutside } from "../ui";
import { Field, Select, Text } from "../person/forms";
import { EmptyGlyph } from "../person/cards";
import { TEAM } from "../manager/hrmTeam";
import { DmsUpload } from "../dms/upload";

const NOTE_UPLOAD = { source: "notizen.datei" as const, entityType: null, entityId: null, slot: "notiz", knownMetadata: {} };
import {
  addFolder,
  addNote,
  folderIcon,
  foldersOf,
  noteStamp,
  notesOf,
  onNotes,
  removeNote,
  updateNote,
  type Note,
  type NoteTodo,
} from "./notesStore";

type Sort = "neu" | "alt" | "edit";
const SORTS: { id: Sort; label: string }[] = [
  { id: "neu", label: "Neueste" },
  { id: "alt", label: "Älteste" },
  { id: "edit", label: "Zuletzt editiert" },
];
type Flag = "todo" | "files" | "link";
const FLAGS: { id: Flag; label: string }[] = [
  { id: "todo", label: "Mit To-Do" },
  { id: "files", label: "Mit Dateien" },
  { id: "link", label: "Mit Verknüpfung" },
];

const TIMES = Array.from({ length: 24 }, (_, i) => `${String(7 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const TERMINE = ["Kundentermin Lunixo AG", "Teambesprechung Montag", "Jahresgespräch", "Beratung Betriebsversicherung", "Telefonat Versicherer"];

function useNotes() {
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => onNotes(bump), []);
}

export function NotizenPage({
  book,
  owner,
  photo,
  defaultFolder,
  scope,
}: {
  book: string;
  owner: string;
  photo?: string;
  defaultFolder?: string;
  /** Partner file opened from an app (Verträge …): only that app's notes while the bubble is on. */
  scope?: AppScope;
}) {
  useNotes();
  const notes = notesOf(book);
  const folders = foldersOf(book);
  const [folder, setFolder] = useState<string>("Alle");
  const [sort, setSort] = useState<Sort>("neu");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [snack, setSnack] = useState<{ text: string; undo?: () => void } | null>(null);
  const [todoFor, setTodoFor] = useState<string | null>(null);
  const [terminFor, setTerminFor] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const filterRef = useClickOutside<HTMLDivElement>(filterOpen, () => setFilterOpen(false));

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = notes.filter(
      (n) =>
        (folder === "Alle" || n.folder === folder) &&
        (!q || `${n.title} ${n.body}`.toLowerCase().includes(q)) &&
        (!flags.includes("todo") || n.todos.length > 0) &&
        (!flags.includes("files") || n.files.length > 0) &&
        (!flags.includes("link") || !!n.link || !!n.termin) &&
        (!scope?.on || n.app === scope.label || scopeMatches(scope, `${n.title} ${n.body} ${n.folder}`)),
    );
    const key = (n: Note) => (sort === "edit" ? n.at : n.created);
    return list.slice().sort((x, y) => (sort === "alt" ? key(x).localeCompare(key(y)) : key(y).localeCompare(key(x))));
  }, [notes, folder, query, flags, sort, scope?.on, scope?.label]);

  const open = shown.find((n) => n.id === openId) ?? shown[0] ?? null;
  const count = (f: string) => notes.filter((n) => n.folder === f).length;

  const create = () => {
    leaveEdit();
    const n = addNote(book, { folder: folder !== "Alle" ? folder : defaultFolder ?? "Nicht zugewiesen", ...(scope?.on ? { app: scope.label } : {}) });
    setQuery("");
    setFlags([]);
    setOpenId(n.id);
    setEditing(n.id);
  };
  const remove = (n: Note) => {
    const undo = removeNote(book, n.id);
    setEditing(null);
    setSnack({ text: "Notiz wurde gelöscht.", undo });
  };

  /** Leaving a note that is being edited: a brand-new note left empty disappears again. */
  const leaveEdit = () => {
    if (!editing) return;
    const n = notesOf(book).find((x) => x.id === editing);
    if (n && !n.title.trim() && !n.body.trim()) removeNote(book, n.id);
    setEditing(null);
  };
  const select = (id: string) => {
    if (editing && editing !== id) leaveEdit();
    setOpenId(id);
  };
  const addFiles = (n: Note, names: string[]) => {
    updateNote(book, n.id, { files: [...n.files, ...names] });
    setSnack({ text: names.length === 1 ? "Datei wurde hochgeladen." : `${names.length} Dateien wurden hochgeladen.` });
  };

  const empty = notes.length === 0 && !editing;

  return (
    <div className="content-shell nb-shell">
      <div className="nb-page">
        <aside className="nb-side">
          <header className="nb-owner">
            <span className="nb-owner-disc">
              {photo ? <img className="nb-owner-photo" src={photo} alt="" /> : null}
              <img className="nb-owner-icon" src={a.notesInfo} alt="" />
            </span>
            <span>
              <strong>Notizbuch</strong>
              <small>{owner}</small>
            </span>
          </header>
          <nav className="nb-folders" aria-label="Ordner">
            <button type="button" className={folder === "Alle" ? "nb-folder active" : "nb-folder"} onClick={() => setFolder("Alle")}>
              <span>Alle</span>
              {notes.length ? <em>{notes.length}</em> : null}
            </button>
            {folders.map((f) => (
              <button type="button" key={f} className={folder === f ? "nb-folder active" : "nb-folder"} onClick={() => setFolder(f)}>
                <span>
                  <img src={folderIcon(f)} alt="" width={24} height={24} />
                  {f}
                </span>
                {count(f) ? <em>{count(f)}</em> : null}
              </button>
            ))}
          </nav>
        </aside>

        <section className="nb-panel">
          <header className="nb-head">
            <h2>Notizen</h2>
            <div className="nb-tools">
              <button type="button" className="nb-new" onClick={create}>
                <Icon src={a.noteNew} size={30} />
                Neue Notiz
              </button>
              <span className="nb-vline" aria-hidden />
              {searching ? (
                <input
                  className="text-field nb-search"
                  autoFocus
                  value={query}
                  placeholder="Notizen durchsuchen"
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setQuery("");
                      setSearching(false);
                    }
                  }}
                  onBlur={() => !query && setSearching(false)}
                />
              ) : (
                <button type="button" className="nb-circle" aria-label="Suchen" onClick={() => setSearching(true)}>
                  <Icon src={a.searchDark} size={20} />
                </button>
              )}
              <div className="nb-filter" ref={filterRef}>
                <button type="button" className={flags.length ? "nb-circle on" : "nb-circle"} aria-label="Filter" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
                  <Icon src={a.kmFilter} size={26} />
                </button>
                {filterOpen ? (
                  <div className="nb-menu nb-filter-menu" role="menu">
                    {FLAGS.map((f) => (
                      <label key={f.id} className="nb-check">
                        <input
                          type="checkbox"
                          checked={flags.includes(f.id)}
                          onChange={() => setFlags(flags.includes(f.id) ? flags.filter((x) => x !== f.id) : [...flags, f.id])}
                        />
                        {f.label}
                      </label>
                    ))}
                    {flags.length ? (
                      <button type="button" className="nb-reset" onClick={() => setFlags([])}>
                        Filter zurücksetzen
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </header>

          {empty ? (
            <div className="nb-empty">
              <div className="pp-empty-art">
                <span className="plate p3" />
                <span className="plate p2" />
                <span className="plate p1" />
                <span className="orb">
                  <EmptyGlyph src={a.navNotes} />
                </span>
              </div>
              <strong>Noch keine Notizen angelegt</strong>
              <p>
                Du kannst neue Notizen{" "}
                <button type="button" className="pp-empty-link" onClick={create}>
                  hier anlegen
                </button>
                .
              </p>
            </div>
          ) : (
            <div className="nb-body">
              <div className="nb-list">
                <div className="nb-list-head">
                  <label className="nb-folder-pick">
                    <select value={folder} onChange={(e) => setFolder(e.target.value)}>
                      <option value="Alle">Alle Schnellnotizen</option>
                      {folders.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                    <span className="nb-folder-pick-label">{folder === "Alle" ? "Alle Schnellnotizen" : folder}</span>
                    <em>{folder === "Alle" ? notes.length : count(folder)}</em>
                    <Icon src={a.chevronDown} size={18} />
                  </label>
                  <button type="button" className="nb-folder-add" aria-label="Ordner anlegen" title="Ordner anlegen" onClick={() => setNewFolder("")}>
                    <Icon src={a.noteFolderAdd} size={32} />
                  </button>
                </div>
                <div className="nb-sorts">
                  {SORTS.map((s) => (
                    <button type="button" key={s.id} className={sort === s.id ? "nb-chip active" : "nb-chip"} onClick={() => setSort(s.id)}>
                      {s.label}
                    </button>
                  ))}
                </div>
                {query || flags.length || scope ? (
                  <div className="nb-bubbles">
                    {scope ? (
                      scope.on ? (
                        <button type="button" className="nb-bubble scope" title="Filter entfernen: alle Notizen" onClick={() => scope.set(false)}>
                          {scope.label} <Icon src={a.iconCloseDark} size={8} />
                        </button>
                      ) : (
                        <button type="button" className="nb-bubble scope-off" onClick={() => scope.set(true)}>
                          <Icon src={a.plusCircle} size={12} /> Nur {scope.label}
                        </button>
                      )
                    ) : null}
                    {query ? (
                      <button type="button" className="nb-bubble" onClick={() => { setQuery(""); setSearching(false); }}>
                        „{query}“ <Icon src={a.iconCloseDark} size={8} />
                      </button>
                    ) : null}
                    {flags.map((f) => (
                      <button type="button" key={f} className="nb-bubble" onClick={() => setFlags(flags.filter((x) => x !== f))}>
                        {FLAGS.find((x) => x.id === f)?.label} <Icon src={a.iconCloseDark} size={8} />
                      </button>
                    ))}
                  </div>
                ) : null}
                <p className="nb-total">
                  {shown.length} {shown.length === 1 ? "Notiz" : "Notizen"} Gesamt
                </p>
                <div className="nb-cards">
                  {shown.map((n) => (
                    <div
                      role="button"
                      tabIndex={0}
                      key={n.id}
                      className={open?.id === n.id ? "nb-card active" : "nb-card"}
                      onClick={() => select(n.id)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && select(n.id)}
                    >
                      <small>{noteStamp(n.at)}</small>
                      <strong>{n.title || "Neue Notiz"}</strong>
                      <span className="nb-card-text">{n.body || "Kein Text"}</span>
                      <span className="nb-card-folder">
                        <img className="nb-chev" src={a.noteChevron} alt="" width={9} height={5} />
                        <img src={folderIcon(n.folder)} alt="" width={18} height={18} />
                        {n.folder}
                        {n.todos.some((t) => t.reminder) ? <img className="nb-card-bell" src={a.calBell} alt="Erinnerung" width={14} height={14} /> : null}
                      </span>
                      <span className="nb-card-menu" onClick={(e) => e.stopPropagation()}>
                        <NoteMenu
                          editing={editing === n.id}
                          onEdit={() => { select(n.id); setEditing(editing === n.id ? null : n.id); }}
                          onFiles={(names) => addFiles(n, names)}
                          onTermin={() => setTerminFor(n.id)}
                          onTodo={() => setTodoFor(n.id)}
                          onDelete={() => remove(n)}
                        />
                      </span>
                    </div>
                  ))}
                  {shown.length === 0 ? <p className="nb-none">Keine Notizen gefunden.</p> : null}
                </div>
              </div>

              <div className="nb-detail-wrap">
                {open ? (
                  <NoteDetail
                    key={open.id}
                    note={open}
                    editing={editing === open.id}
                    folders={folders}
                    onChange={(patch) => updateNote(book, open.id, patch)}
                    onEdit={() => setEditing(editing === open.id ? null : open.id)}
                    onStopEdit={() => leaveEdit()}
                    onDelete={() => remove(open)}
                    onTodo={() => setTodoFor(open.id)}
                    onTermin={() => setTerminFor(open.id)}
                    onFiles={(names) => addFiles(open, names)}
                    onRemoveTodo={(i) => {
                      const before = open.todos;
                      updateNote(book, open.id, { todos: before.filter((_, j) => j !== i) }, false);
                      setSnack({ text: "Erinnerung entfernt.", undo: () => updateNote(book, open.id, { todos: before }, false) });
                    }}
                    onUnlinkTermin={() => updateNote(book, open.id, { termin: undefined }, false)}
                  />
                ) : (
                  <p className="nb-none center">Wähle links eine Notiz aus.</p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {todoFor ? (
        <TodoModal
          note={notes.find((n) => n.id === todoFor)!}
          notes={notes}
          onClose={() => setTodoFor(null)}
          onSave={(noteId, todo) => {
            const target = notesOf(book).find((n) => n.id === noteId);
            if (target) updateNote(book, noteId, { todos: [...target.todos, todo], link: target.link || todo.partner }, false);
            setTodoFor(null);
            setOpenId(noteId);
            setSnack({ text: "To-Do erstellt." });
          }}
        />
      ) : null}
      {terminFor ? (
        <TerminModal
          onClose={() => setTerminFor(null)}
          onSave={(termin) => {
            updateNote(book, terminFor, { termin }, false);
            setTerminFor(null);
            setSnack({ text: "Termin verknüpft." });
          }}
        />
      ) : null}
      {newFolder !== null ? (
        <div className="wmodal" role="dialog" aria-label="Ordner anlegen">
          <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={() => setNewFolder(null)} />
          <div className="wmodal-body nb-modal">
            <button type="button" className="wmodal-close" aria-label="Schließen" onClick={() => setNewFolder(null)}>
              <img src={a.iconCloseDark} alt="" width={16} height={16} />
            </button>
            <h2>Ordner anlegen</h2>
            <Field label="Name">
              <Text value={newFolder} onChange={setNewFolder} placeholder="z. B. Schäden" />
            </Field>
            <footer className="wmodal-foot centered">
              <button type="button" className="btn-secondary" onClick={() => setNewFolder(null)}>
                Abbrechen
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!newFolder.trim() || folders.includes(newFolder.trim())}
                onClick={() => {
                  addFolder(book, newFolder);
                  setFolder(newFolder.trim());
                  setNewFolder(null);
                  setSnack({ text: `Ordner „${newFolder.trim()}“ angelegt.` });
                }}
              >
                Anlegen
              </button>
            </footer>
          </div>
        </div>
      ) : null}
      {snack ? <Snackbar message={snack.text} onUndo={snack.undo ? () => { snack.undo?.(); setSnack(null); } : undefined} onClose={() => setSnack(null)} /> : null}
    </div>
  );
}

/** The ⋮ of a note (Figma Kontext Menu 13537:84640): on every card and on the open note. */
function NoteMenu({
  editing,
  onEdit,
  onFiles,
  onTermin,
  onTodo,
  onDelete,
}: {
  editing: boolean;
  onEdit: () => void;
  onFiles: (names: string[]) => void;
  onTermin: () => void;
  onTodo: () => void;
  onDelete: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const ref = useClickOutside<HTMLDivElement>(menu, () => setMenu(false));
  const pick = (fn: () => void) => () => {
    setMenu(false);
    fn();
  };
  return (
    <div className="nb-menu-wrap" ref={ref}>
      <button type="button" className="nb-dots" aria-label="Notiz Menü" aria-expanded={menu} onClick={() => setMenu(!menu)}>
        <Icon src={a.contextMenu} size={20} />
      </button>
      {menu ? (
        <div className="nb-menu nb-ctx" role="menu">
          <button type="button" role="menuitem" onClick={pick(onEdit)}>
            <Icon src={a.menuEdit} size={26} />
            {editing ? "Bearbeiten beenden" : "Editieren"}
          </button>
          {/* The one DMS upload (source notizen.datei): picks the files, the note keeps their names. */}
          <DmsUpload context={NOTE_UPLOAD} className="nb-ctx-upload" note={false} defer onFiles={(files) => { setMenu(false); onFiles(files.map((f) => f.name)); }}>
            <Icon src={a.noteMenuFiles} size={26} />
            Datei hochladen
          </DmsUpload>
          <button type="button" role="menuitem" onClick={pick(onTermin)}>
            <Icon src={a.calendar} size={26} />
            Termin verknüpfen
          </button>
          <button type="button" role="menuitem" onClick={pick(onTodo)}>
            <Icon src={a.noteMenuTodo} size={26} />
            To-Do setzen
          </button>
          <span className="nb-menu-line" aria-hidden />
          <button type="button" role="menuitem" className="danger" onClick={pick(onDelete)}>
            <Icon src={a.trash} size={26} />
            Löschen
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Folder / Verknüpfung line of the open note (chevron + icon + value); a click opens the pick list. */
function MetaPick({ icon, value, placeholder, options, onPick }: { icon: string; value: string; placeholder?: string; options: string[]; onPick: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useClickOutside<HTMLDivElement>(open, () => setOpen(false));
  const list = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="nb-meta-pick" ref={ref}>
      <button type="button" className="nb-meta-row" aria-expanded={open} onClick={() => setOpen(!open)}>
        <img className="nb-chev" src={a.noteChevron} alt="" width={9} height={5} />
        <img src={icon} alt="" width={24} height={24} />
        {value || placeholder}
      </button>
      {open ? (
        <div className="nb-menu nb-pick-menu" role="listbox">
          {options.length > 8 ? <input className="text-field nb-pick-search" autoFocus value={q} placeholder="Suchen" onChange={(e) => setQ(e.target.value)} /> : null}
          <div className="nb-pick-list">
            {placeholder ? (
              <button type="button" role="option" aria-selected={!value} className={!value ? "on" : undefined} onClick={() => { onPick(""); setOpen(false); }}>
                {placeholder}
              </button>
            ) : null}
            {list.map((o) => (
              <button type="button" role="option" key={o} aria-selected={o === value} className={o === value ? "on" : undefined} onClick={() => { onPick(o); setOpen(false); }}>
                {o}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Grows with its text (no inner scrollbar). */
function AutoArea({ value, onChange, placeholder, className, onKeyDown, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; className: string; onKeyDown?: (e: React.KeyboardEvent) => void; autoFocus?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={1} autoFocus={autoFocus} className={className} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />;
}

/**
 * The open note. View mode (Figma 13433:378301) and edit mode (new note / Editieren, Figma 13433:376586) share the
 * layout: in edit mode title and text are typed right into the card ("Titel hier eingeben", "Text hier eingeben"),
 * saved as you type; leaving the note (another card, Esc) ends it.
 */
function NoteDetail({
  note,
  editing,
  folders,
  onChange,
  onEdit,
  onStopEdit,
  onDelete,
  onTodo,
  onTermin,
  onFiles,
  onRemoveTodo,
  onUnlinkTermin,
}: {
  note: Note;
  editing: boolean;
  folders: string[];
  onChange: (patch: Partial<Note>) => void;
  onEdit: () => void;
  onStopEdit: () => void;
  onDelete: () => void;
  onTodo: () => void;
  onTermin: () => void;
  onFiles: (names: string[]) => void;
  onRemoveTodo: (index: number) => void;
  onUnlinkTermin: () => void;
}) {
  const [showTodo, setShowTodo] = useState(false);
  const people = useMemo(() => TEAM.map((m) => m.name).sort((x, y) => x.localeCompare(y)), []);
  const reminders = note.todos.filter((t) => t.reminder);
  const esc = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onStopEdit();
  };
  return (
    <article className={editing ? "nb-detail editing" : "nb-detail"}>
      <div className="nb-detail-meta">
        <MetaPick icon={folderIcon(note.folder)} value={note.folder} options={folders} onPick={(folder) => onChange({ folder: folder || "Nicht zugewiesen" })} />
        <MetaPick
          icon={a.noteUser}
          value={note.link}
          placeholder={editing ? "Unbekannter Kunde" : "Keine Verknüpfung"}
          options={note.link && !people.includes(note.link) ? [note.link, ...people] : people}
          onPick={(link) => onChange({ link })}
        />
        {note.termin ? (
          <span className="nb-meta-row">
            <img className="nb-chev" src={a.noteChevron} alt="" width={9} height={5} />
            <img src={a.calendar} alt="" width={22} height={22} />
            {note.termin}
            <button type="button" className="nb-x" aria-label="Termin lösen" onClick={onUnlinkTermin}>
              <Icon src={a.iconCloseDark} size={8} />
            </button>
          </span>
        ) : null}
        <div className="nb-detail-actions">
          <NoteMenu editing={editing} onEdit={onEdit} onFiles={onFiles} onTermin={onTermin} onTodo={onTodo} onDelete={onDelete} />
        </div>
      </div>
      <small className="nb-date">{noteStamp(note.at)}</small>
      {editing ? (
        <AutoArea
          className="nb-title-input"
          autoFocus={!note.title}
          value={note.title}
          placeholder="Titel hier eingeben"
          onChange={(title) => onChange({ title: title.replace(/\n/g, " ") })}
          onKeyDown={(e) => {
            esc(e);
            if (e.key === "Enter") {
              e.preventDefault();
              (e.currentTarget.parentElement?.querySelector(".nb-body-input") as HTMLTextAreaElement | null)?.focus();
            }
          }}
        />
      ) : (
        <h3>{note.title || "Neue Notiz"}</h3>
      )}
      {reminders.length ? (
        <div className="nb-banner">
          <Icon src={a.calBell} size={20} />
          <span>{reminders.length === 1 ? "Eine aktive Erinnerung gesetzt." : `${reminders.length} aktive Erinnerungen gesetzt.`}</span>
          <button type="button" onClick={() => setShowTodo(!showTodo)}>
            {showTodo ? "Erinnerung ausblenden" : "Erinnerung anzeigen"}
          </button>
        </div>
      ) : null}
      {showTodo || note.todos.some((t) => !t.reminder) ? (
        <ul className="nb-todos">
          {note.todos.map((t, i) =>
            showTodo || !t.reminder ? (
              <li key={i}>
                <Icon src={a.noteMenuTodo} size={20} />
                <span>
                  <strong>{t.name}</strong>
                  <small>
                    {t.am.split("-").reverse().join(".")}, {t.um}
                    {t.partner ? ` · ${t.partner}` : ""}
                    {t.reminder ? " · Erinnerung aktiv" : ""}
                  </small>
                  {t.kommentar ? <em>{t.kommentar}</em> : null}
                </span>
                <button type="button" className="nb-x" aria-label="To-Do entfernen" onClick={() => onRemoveTodo(i)}>
                  <Icon src={a.iconCloseDark} size={8} />
                </button>
              </li>
            ) : null,
          )}
        </ul>
      ) : null}
      {editing ? (
        <AutoArea className="nb-body-input" value={note.body} placeholder="Text hier eingeben" onChange={(body) => onChange({ body })} onKeyDown={esc} />
      ) : (
        <div className="nb-text" onDoubleClick={onEdit}>
          {note.body || <span className="nb-muted">Kein Text</span>}
        </div>
      )}
      {note.files.length ? (
        <div className="nb-files">
          {note.files.map((f, i) => (
            <span key={i} className="nb-file">
              <Icon src={a.noteMenuFiles} size={18} />
              {f}
            </span>
          ))}
        </div>
      ) : null}
    </article>
  );
}

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** "To-Do setzen" (Figma Reminder (To-Do) in Notiz erstellen). */
function TodoModal({ note, notes, onClose, onSave }: { note: Note; notes: Note[]; onClose: () => void; onSave: (noteId: string, todo: NoteTodo) => void }) {
  const [name, setName] = useState(note.title ? `Nachfassen: ${note.title}` : "");
  const [am, setAm] = useState(todayIso());
  const [um, setUm] = useState("09:00");
  const [reminder, setReminder] = useState(true);
  const [noteId, setNoteId] = useState(note.id);
  const [partner, setPartner] = useState(note.link);
  const [kommentar, setKommentar] = useState("");
  const people = useMemo(() => TEAM.map((m) => m.name).sort((x, y) => x.localeCompare(y)), []);
  const titles = notes.map((n) => n.title || "Neue Notiz");
  const ok = name.trim() && am && um;
  return (
    <div className="wmodal" role="dialog" aria-label="To-Do setzen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body nb-modal">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>To-Do setzen</h2>
        <div className="nb-modal-form">
          <Field label="Name" required>
            <Text value={name} onChange={setName} placeholder="Was ist zu tun?" />
          </Field>
          <div className="nb-editor-grid">
            <Field label="Datum" required>
              <input className="text-field" type="date" value={am} onChange={(e) => setAm(e.target.value)} />
            </Field>
            <Field label="Uhrzeit" required>
              <Select value={um} onChange={setUm} options={TIMES} placeholder="Um" />
            </Field>
          </div>
          <div className="nb-switch-row">
            <span>Erinnerung aktivieren</span>
            <button type="button" role="switch" aria-checked={reminder} aria-label="Erinnerung aktivieren" className={reminder ? "sw-switch on" : "sw-switch"} onClick={() => setReminder(!reminder)}>
              <span className="sw-switch-knob" />
            </button>
          </div>
          <Field label="Verknüpfte Notiz">
            <Select
              value={titles[notes.findIndex((n) => n.id === noteId)] ?? ""}
              onChange={(v) => {
                const hit = notes[titles.indexOf(v)];
                if (hit) setNoteId(hit.id);
              }}
              options={titles}
            />
          </Field>
          <Field label="Verknüpfter Partner">
            <Select value={partner} onChange={setPartner} options={partner && !people.includes(partner) ? [partner, ...people] : people} placeholder="Keine Verknüpfung" />
          </Field>
          <label className="block">
            <span className="field-label">Kommentar</span>
            <textarea className="text-field nb-textarea small" value={kommentar} onChange={(e) => setKommentar(e.target.value)} />
          </label>
        </div>
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" disabled={!ok} onClick={() => onSave(noteId, { name: name.trim(), am, um, reminder, partner, kommentar: kommentar.trim() })}>
            Fertig
          </button>
        </footer>
      </div>
    </div>
  );
}

function TerminModal({ onClose, onSave }: { onClose: () => void; onSave: (termin: string) => void }) {
  const [termin, setTermin] = useState("");
  return (
    <div className="wmodal" role="dialog" aria-label="Termin verknüpfen">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="wmodal-body nb-modal">
        <button type="button" className="wmodal-close" aria-label="Schließen" onClick={onClose}>
          <img src={a.iconCloseDark} alt="" width={16} height={16} />
        </button>
        <h2>Termin verknüpfen</h2>
        <div className="nb-modal-form">
          <Field label="Termin" required>
            <Select value={termin} onChange={setTermin} options={TERMINE} placeholder="Termin wählen" />
          </Field>
        </div>
        <footer className="wmodal-foot centered">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button type="button" className="btn-primary" disabled={!termin} onClick={() => onSave(termin)}>
            Verknüpfen
          </button>
        </footer>
      </div>
    </div>
  );
}
