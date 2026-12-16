import * as a from "../assets/index";
import { Icon } from "../ui";
import { RELEASES } from "./releaseData";

/** "Termine: …" → the label before the first colon in bold, the rest normal. */
function Punkt({ text }: { text: string }) {
  const at = text.indexOf(": ");
  if (at < 1 || at > 40) return <>{text}</>;
  return (
    <>
      <strong>{text.slice(0, at + 1)}</strong>
      {text.slice(at + 1)}
    </>
  );
}

/** Home → Admin → Release Notes: every published update, newest first, in plain language for the client. */
export function ReleaseNotes() {
  return (
    <div className="content-shell rn-shell">
      <section className="rn-page">
        <header className="rn-head">
          <h1>Release Notes</h1>
          <p>Was sich im Wino-Prototyp geändert hat – die neueste Version steht oben.</p>
        </header>
        <ol className="rn-list">
          {RELEASES.map((r, i) => (
            <li className={i === 0 ? "rn-item latest" : "rn-item"} key={`${r.datum}-${r.titel}`}>
              <div className="rn-date">
                <Icon src={a.calendarNav} size={18} />
                {r.datum}
                {i === 0 ? <span className="rn-new">Neu</span> : null}
              </div>
              <div className="rn-card">
                <h2>{r.titel}</h2>
                <ul>
                  {r.punkte.map((p) => {
                    const [text, link] = typeof p === "string" ? [p, ""] : p;
                    return (
                      <li key={text}>
                        <Punkt text={text} />
                        {link ? (
                          <>
                            {" "}
                            <a className="rn-link" href={link} target="_blank" rel="noreferrer">
                              Seite öffnen
                            </a>
                          </>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
