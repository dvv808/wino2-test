import * as a from "../assets/index";
import { Icon } from "../ui";
import type { Aufloesung } from "./aufloesung";

type Row = { icon: string; label: string; state: string; done?: boolean };

/**
 * Profil → Kooperation → Gültig → Editieren: "Kooperation bearbeiten", the overlay of the Maklermandat ("Vereinbarung
 * erstellen", same `mm-create` cards). Neues Dienstverhältnis starts the Beschäftigungsverhältnis workflow;
 * Dienstverhältnis auflösen starts the Auflösung workflow (the person is Mitarbeiter ehemalig after the Ende).
 */
export function KooperationCreate({
  name,
  gueltig,
  aufloesung,
  onNeu,
  onAufloesen,
  onClose,
}: {
  name: string;
  /** There is a gültiges Dienstverhältnis to end. */
  gueltig: boolean;
  aufloesung: Aufloesung | null;
  onNeu: () => void;
  onAufloesen: () => void;
  onClose: () => void;
}) {
  const first = name.split(" ")[0];
  const aufgeloest = aufloesung?.status === "abgeschlossen";
  const options: { id: string; title: string; copy: string; tree: Row[]; button: string; enabled: boolean; onClick: () => void; hint?: string }[] = [
    {
      id: "neu",
      title: "Neues Dienstverhältnis",
      copy: `Startet den Beschäftigungsverhältnis Workflow für ${first}: Offene Aufgaben, Dienstverhältnis, Arbeitszeit & Entgelt, Organigramm, Dokumentenfreigabe und Signaturen.`,
      tree: [
        { icon: a.suitcaseWork, label: "Dienstverhältnis", state: "Entwurf" },
        { icon: a.docList, label: "Arbeitsvertrag", state: "Entwurf" },
        { icon: a.docList, label: "Dienstzettel § 2 AVRAG", state: "Entwurf" },
      ],
      button: "Erstellen",
      enabled: true,
      onClick: onNeu,
    },
    {
      id: "aufloesen",
      title: "Dienstverhältnis auflösen",
      copy: aufgeloest
        ? `Aufgelöst zum ${aufloesung?.ende}. Die Auflösung kann im Workflow noch angesehen und angepasst werden.`
        : `Kündigung, einvernehmliche Auflösung, Entlassung oder Austritt erfassen. Ab dem Tag nach dem Ende ist ${first} Mitarbeiter ehemalig.`,
      tree: [
        { icon: a.docMissing, label: "Auflösung", state: aufgeloest ? `zum ${aufloesung?.ende}` : aufloesung ? "Entwurf" : "Neu", done: aufgeloest },
        { icon: a.tickList, label: "Abwicklung", state: aufgeloest ? "Fertig" : "Entwurf", done: aufgeloest },
      ],
      button: aufgeloest ? "Auflösung öffnen" : aufloesung ? "Fortsetzen" : "Auflösen",
      enabled: gueltig || Boolean(aufloesung),
      hint: gueltig || aufloesung ? undefined : "Es gibt kein gültiges Dienstverhältnis.",
      onClick: onAufloesen,
    },
  ];
  return (
    <div className="umw-modal" role="dialog" aria-label="Kooperation bearbeiten">
      <button type="button" className="wmodal-scrim" aria-label="Schließen" onClick={onClose} />
      <div className="umw-body mm-create-body">
        <header className="review-titlebar">
          <span className="review-titlebar-label">Kooperation bearbeiten</span>
          <button type="button" className="review-titlebar-close" aria-label="Schließen" onClick={onClose}>
            <Icon src={a.iconCloseDark} size={12} />
          </button>
        </header>
        <div className="mm-create-content">
          <h2>Was möchtest du tun?</h2>
          <div className="mm-create-cards">
            {options.map((option) => (
              <article className="mm-create-card" key={option.id}>
                <div className="mm-ov-group">
                  {option.tree.map((entry, index) => (
                    <div className={index === 0 ? "mm-ov-row" : "mm-ov-row nested"} key={entry.label}>
                      <span className="mm-contact-icon">
                        <Icon src={entry.icon} size={18} />
                      </span>
                      <span className="mm-ov-copy">
                        <strong>{entry.label}</strong>
                        <small>{entry.state}</small>
                      </span>
                      <Icon src={entry.done ? a.checkGreen : a.onhold} size={20} />
                    </div>
                  ))}
                </div>
                <h3>{option.title}</h3>
                <p>{option.hint ?? option.copy}</p>
                <button type="button" className="btn-primary" disabled={!option.enabled} onClick={option.enabled ? option.onClick : undefined}>
                  {option.button}
                </button>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
