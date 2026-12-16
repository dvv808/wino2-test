import * as a from "../assets/index";

/**
 * App scope of the shared third-nav group (Dokumente · Notizen · Mail · Workflows) on a partner file: opened from an
 * app other than Person (e.g. Verträge), the page shows only what belongs to that app. The scope is a filter bubble
 * ("Verträge ×"): removing it shows everything, "Nur Verträge" switches back.
 */
export type AppScope = { label: string; on: boolean; set: (on: boolean) => void };

/** Words that mark mails / notes / workflows as belonging to an app. */
export const SCOPE_WORDS: Record<string, RegExp> = {
  Verträge: /vertrag|verträge|polizze|angebot|prämie|kündigung|vollmacht|versicherung|kooperation|maklervereinbarung|deckung/i,
  Schäden: /schaden|schäden|unfall|glasbruch|sachverständig|gutachten/i,
  Angebote: /angebot|offert|tarif|prämie/i,
};

export const scopeMatches = (scope: AppScope | undefined, text: string) =>
  !scope || !scope.on || (SCOPE_WORDS[scope.label] ?? new RegExp(scope.label, "i")).test(text);

export function ScopeBar({ scope, total, className = "" }: { scope?: AppScope; total?: number; className?: string }) {
  if (!scope) return null;
  return (
    <div className={`scope-bar ${className}`.trim()}>
      {scope.on ? (
        <>
          <button type="button" className="mb-ant-bubble" onClick={() => scope.set(false)} title="Filter entfernen: alles anzeigen">
            {scope.label}
            <img src={a.iconCloseDark} alt={`Filter ${scope.label} entfernen`} width={12} height={12} />
          </button>
          <span className="scope-bar-note">
            Gefiltert auf {scope.label}
            {total !== undefined ? ` · ${total}` : ""}
          </span>
        </>
      ) : (
        <>
          <button type="button" className="scope-bar-back" onClick={() => scope.set(true)}>
            <img src={a.plusCircle} alt="" width={16} height={16} />
            Nur {scope.label}
          </button>
          <span className="scope-bar-note">Alle Inhalte des Partners</span>
        </>
      )}
    </div>
  );
}
