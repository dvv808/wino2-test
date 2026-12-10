import { useEffect, useState } from "react";
import * as a from "../assets/index";
import { DmsUpload } from "../dms/upload";
import { Icon } from "../ui";
import { WINO_USER } from "./kooperation";
import { member } from "./hrmTeam";
import { WbDocTable, WbFolderTree } from "./WbManager";
import { addBewerberDocs, bewerberFolders, bewerbungOf, onBewerberDocs, type BDoc, type BFolder } from "./bewerber";

/**
 * Mitarbeiter tab → Dokumente of a Bewerber: the DMS three-pane look (folder tree, folder table, preview) on the
 * Bewerber's own file "Bewerbung <Name>" with the subfolders Bewerbungsunterlagen, Zeugnisse & Nachweise,
 * Gesprächsprotokolle, Korrespondenz, Angebot & Vertrag. Upload via the one DMS upload (source hrm.bewerbung).
 */
const UPLOAD = { source: "hrm.bewerbung" as const, entityType: null, entityId: null, slot: "dokument", knownMetadata: {} };

const countOf = (f: BFolder): number => f.files.length + f.children.reduce((n, c) => n + countOf(c), 0);
const find = (root: BFolder, key: string): BFolder | null => (root.key === key ? root : root.children.map((c) => find(c, key)).find(Boolean) ?? null);

/** `startFolder`: open on this subfolder (the Termin tab opens on Gesprächsprotokolle). */
export function BewerberDokumente({ name, startFolder }: { name: string; startFolder?: string }) {
  const [, bump] = useState(0);
  useEffect(() => onBewerberDocs(() => bump((v) => v + 1)), []);
  const b = bewerbungOf(name);
  const root = b ? bewerberFolders(b) : null;
  const [selected, setSelected] = useState(() => root?.children.find((c) => c.name === startFolder)?.key ?? root?.children[0]?.key ?? "");
  const [doc, setDoc] = useState<BDoc | null>(null);
  if (!b || !root) return null;
  const folder = find(root, selected) ?? root;
  const hr = member(b.hr);
  return (
    <div className="content-shell admin-body">
      <div className="dms-browser wbmg-dms">
        <section className="dms-panel dms-tree">
          <header className="dms-panel-head wbmg-dms-head">
            {hr?.photo ? <img src={hr.photo} alt="" /> : null}
            <span>
              <strong>Human Resources: Bewerbung</strong>
              <small>{name}</small>
            </span>
          </header>
          <WbFolderTree
            root={root}
            selected={folder.key}
            onSelect={(f) => {
              setSelected(f.key);
              setDoc(null);
            }}
          />
        </section>
        <section className="dms-panel dms-list">
          <header className="dms-panel-head dms-list-head">
            <div className="dms-list-title">
              <small>{folder.path.slice(0, -1).join(" / ") || "Bewerber"}</small>
              <strong>
                <Icon src={a.folder} size={20} />
                <span>{folder.name}</span>
                <span className="dms-count">{countOf(folder)}</span>
              </strong>
            </div>
            {folder.path.length > 1 ? (
              <div className="dms-list-tools">
                <DmsUpload context={UPLOAD} className="btn-secondary wbmg-upload" note={false} onFiles={(files) => addBewerberDocs(name, folder.name, files.map((f) => f.name), WINO_USER)}>
                  <Icon src={a.upload} size={16} />
                  Hochladen
                </DmsUpload>
              </div>
            ) : null}
          </header>
          <WbDocTable folder={folder} onPick={setDoc} picked={doc?.id ?? null} />
        </section>
        <section className="dms-panel dms-preview wbmg-preview">
          {doc ? (
            <>
              <header className="dms-panel-head">
                <span className="wbmg-preview-title">
                  <strong>{doc.name}</strong>
                  <small>
                    {doc.name.split(".").pop()?.toUpperCase()} · abgelegt {doc.at.slice(0, 10).split("-").reverse().join(".")} · {doc.by}
                  </small>
                </span>
              </header>
              <div className="wbmg-preview-page">
                <img src={a.docPage1} alt={`Vorschau ${doc.name}`} />
              </div>
            </>
          ) : (
            <p className="dms-empty">Wähle ein Dokument, um es hier anzusehen.</p>
          )}
        </section>
      </div>
    </div>
  );
}
