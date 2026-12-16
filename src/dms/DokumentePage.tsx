import { ScopeBar, type AppScope } from "../person/ScopeBar";
import { DmsBrowser } from "./DmsBrowser";

/** Partner-file app → its folder in the partner's DMS folder (Verträge = Polizzen …). */
const SCOPE_FOLDER: Record<string, string> = { Verträge: "Polizzen", Schäden: "Schäden", Angebote: "Vereinbarungen" };

/**
 * The one Dokumente page behind every "Dokumente" pill of a third nav (partner files, Mitarbeiter tab, Abteilung,
 * HRM, Bestand, Organisation, Finanzen, workflow dock tabs): the DMS browser, as in Mein Bereich → Dokumente.
 * Bewerber keep their own Bewerbung folders (BewerberDokumente).
 * `scope` (partner file opened from an app): opens that app's folder; removing the bubble opens the whole partner folder.
 */
export function DokumentePage({
  title = "Dokumente",
  className = "",
  start,
  scope,
}: {
  title?: string;
  className?: string;
  start?: string;
  scope?: AppScope;
}) {
  const sub = scope?.on && start ? SCOPE_FOLDER[scope.label] : undefined;
  const from = sub ? `${start}/${sub}` : start;
  return (
    <div className={`content-shell admin-body ${className}`.trim()}>
      <DmsBrowser key={from} ansicht="Standard" title={title} start={from} toolbar={<ScopeBar scope={scope} className="dms-scope" />} />
    </div>
  );
}
