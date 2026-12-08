import { useEffect, useState, useSyncExternalStore } from "react";
import * as a from "../assets";
import { useWorkflow } from "../workflow";
import { acceptCall, currentCall, endCall, onCall } from "./callStore";

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`);

/**
 * Call widget (Figma Wino - Concepts 21903:1423659), fixed bottom right (left of the widget bar) over every page. Only the red button ends the
 * call: no Esc, no outside click, it stays while the user switches pages. The line top right minimises it to a bar.
 */
export function CallWidget() {
  const call = useSyncExternalStore(onCall, currentCall);
  const { openMitarbeiter } = useWorkflow();
  const [now, setNow] = useState(Date.now());
  const [mini, setMini] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const active = call && !call.ringing;
  useEffect(() => {
    if (!call) return;
    setMini(false);
    setNote(null);
  }, [call?.start]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  if (!call) return null;
  const secs = Math.max(0, Math.floor((now - call.start) / 1000));
  const title = call.name ?? "Kein Wino Eintrag";
  const hangUp = (
    <button type="button" className="call-end" aria-label="Anruf beenden" title="Anruf beenden" onClick={endCall}>
      <img src={a.callDecline} alt="" width={40} height={40} />
    </button>
  );
  const accept = (
    <button type="button" className="call-end call-accept" aria-label="Anruf annehmen" title="Anruf annehmen" onClick={acceptCall}>
      <img src={a.callAccept} alt="" width={40} height={40} />
    </button>
  );
  if (mini)
    return (
      <div className={`call-widget mini${call.ringing ? " ringing" : ""}`} role="dialog" aria-label={`Anruf: ${title}`}>
        {call.ringing ? <span className="call-ring-glow" aria-hidden /> : null}
        <button type="button" className="call-mini-open" onClick={() => setMini(false)} title="Anruf öffnen">
          <span className={call.photo ? "call-mini-avatar" : "call-mini-avatar blank"}>
            <img src={call.photo || a.callPersonOutline} alt="" />
          </span>
          <span className="call-mini-text">
            <b>{title}</b>
            <small>{call.ringing ? "Eingehender Anruf" : clock(secs)}</small>
          </span>
        </button>
        {call.ringing ? accept : hangUp}
      </div>
    );
  if (call.ringing)
    // Incoming call (Figma Wino - Concepts 13561:86427): green light running round the card until it is picked up.
    return (
      <div className={`call-widget${mini ? " mini" : ""} ringing`} role="dialog" aria-label={`Eingehender Anruf: ${title}`}>
        <span className="call-ring-glow" aria-hidden />
        <h2 className="call-title">{title}</h2>
        <button type="button" className="call-min" aria-label="Minimieren" title="Minimieren" onClick={() => setMini(true)}>
          <img src={a.callMinimize} alt="" />
        </button>
        <span className="call-visual" aria-hidden>
          <img className="call-rings" src={a.callRings} alt="" />
          <img className="call-glow" src={a.callGlow} alt="" />
          <span className={call.photo ? "call-avatar" : "call-avatar blank"}>
            <img src={call.photo || a.callPersonOutline} alt="" />
          </span>
        </span>
        <strong className="call-incoming">Eingehender Anruf</strong>
        <span className="call-incoming-phone">{call.phone}</span>
        <span className="call-bar">
          <img src={a.callBar} alt="" />
          {accept}
        </span>
      </div>
    );
  return (
    <div className="call-widget" role="dialog" aria-label={`Anruf: ${title}`}>
      <h2 className="call-title">{title}</h2>
      <button type="button" className="call-min" aria-label="Minimieren" title="Minimieren" onClick={() => setMini(true)}>
        <img src={a.callMinimize} alt="" />
      </button>
      <span className="call-visual" aria-hidden>
        <img className="call-rings" src={a.callRings} alt="" />
        <img className="call-glow" src={a.callGlow} alt="" />
        <span className={call.photo ? "call-avatar" : "call-avatar blank"}>
          <img src={call.photo || a.callPersonOutline} alt="" />
        </span>
      </span>
      {note !== null ? (
        <textarea
          className="call-note"
          autoFocus
          placeholder={`Notiz zum Gespräch mit ${title} …`}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      ) : null}
      <span className="call-rail">
        <button type="button" disabled={!call.slug} onClick={() => call.slug && openMitarbeiter(call.slug)}>
          <span className="call-icon-add">
            <img src={a.callPartnerAddPerson} alt="" />
            <img src={a.callPartnerAddPlus} alt="" />
          </span>
          Profil öffnen
        </button>
        <i />
        <button type="button" aria-pressed={note !== null} onClick={() => setNote(note === null ? "" : null)}>
          <img src={a.callNotes} alt="" width={30} height={30} />
          {note === null ? "Notiz erstellen" : "Notiz schließen"}
        </button>
      </span>
      <span className="call-meta">
        <span>{call.phone}</span>
        <span>{clock(secs)}</span>
      </span>
      <span className="call-bar">
        <img src={a.callBar} alt="" />
        {hangUp}
      </span>
    </div>
  );
}
