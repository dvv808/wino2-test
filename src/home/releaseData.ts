/**
 * Home → Admin → Release Notes: what changed in the prototype, in plain German for the client.
 * Every push live adds an entry at the top (newest first). Wherever a point is about one page, give its deep link.
 */
/** A point is plain text, or `[text, link]` with the deep link (`#/…`) to the page it is about, so the client can check it with one click. */
export type ReleasePunkt = string | [text: string, link: string];
export type Release = { datum: string; titel: string; punkte: ReleasePunkt[] };

export const RELEASES: Release[] = [
  {
    datum: "18.12.2026",
    titel: "Kommentar-Modus und Fehlerbehebungen",
    punkte: [
      ["Neu: Verträge öffnen sich im Kunden. Das Öffnen-Symbol in der Vertragsliste öffnet den Vertrag als eigenen Tab in der Kundenakte (Versicherer-Logo, Sparte, Polizzennummer) mit Vertragsdaten, Betreuung und Beschreibung. Mehrere Verträge können gleichzeitig offen sein.", "#/home/bestand/vertraege"],
      ["Bestand: Kunden, Versicherer, Verträge, Schäden, Angebote und Objekte liegen jetzt im Menü „Module“, daneben „Partner anlegen“ als Workflow. Beim Darüberfahren öffnet sich das Menü, und die Pfeile ‹ › blättern mit einem Klick durch die Listen.", "#/home/bestand/kunden"],
      "Alle Module-Menüs (HRM, Mitarbeiter, Mein Bereich, Abteilungen, Organisation, Finanzen) öffnen sich jetzt schon beim Darüberfahren.",
      ["Kunden: Neue Filter in jeder Spalte, wie im Design. Sortieren, Auswahl mit Suche und Gruppen (z. B. Kundenberater nach Aussendienst / Innendienst, PLZ nach Ort, Land mit Flaggen), Status und VIP, eigene Bedingungen („beginnt mit“, „enthält“ … mit Und / Oder) und Geburtsdatum von / bis. Eine rote Zahl zeigt, wie viele Filter in einer Spalte gesetzt sind.", "#/home/bestand/kunden"],
      ["Kunden: „Zuletzt geöffnet“ und „Häufigsten geöffnet“ zeigen die Kunden jetzt als Kartenreihen, sortiert danach, wann bzw. wie oft eine Akte geöffnet wurde. Das gilt auch für Verträge und Angebote.", "#/home/bestand/kunden"],
      ["Bestand → Angebote: Die Liste der Angebote ist fertig.", "#/home/bestand/angebote"],
      "Dashboards: Planner, Partner-Dashboard, Mitarbeiter-Dashboard und Mein Bereich bauen sich jetzt animiert auf, wie das HRM Dashboard: Karten steigen nacheinander ein, Kacheln erscheinen als Welle, Listen gleiten hinein.",
      ["HRM Reiselisten und Weiterbildung: Ein Knopf „Alle aufklappen / Alle zuklappen“ öffnet oder schließt die ganze Tabelle, in den Reiselisten bis zu den Monaten.", "#/management/hrm/reisen"],
      "Schnellfilter-Karten: Die Symbole bleiben jetzt in allen Listen innerhalb ihrer Karte.",
      "Neu: Login-Seite. Der Prototyp ist jetzt mit Benutzername und Passwort geschützt; „Angemeldet bleiben“ hält die Anmeldung 30 Tage. Die Login-Karte baut sich beim Öffnen auf (das Wino-Zeichen dreht sich ein und setzt sich zusammen), nach der Anmeldung erscheint kurz der Wino-Ladebildschirm, und oben laufen kleine Lichtpunkte über das Raster.",
      "Neu: Befehle in der Suche oben rechts. Zum Beispiel „chat philip winter“, „nachricht an philip bin gleich da“, „mail an gertrud betreff Termin“, „kalender morgen“, „arbeitszeit montag“, „homeoffice freitag“, „mitarbeiter anlegen“ oder einfach „organigramm“. Pfeiltasten und Enter wählen; Nachrichten und Mails werden nur vorbereitet, gesendet wird erst mit deinem Klick.",
      ["Konzern-Verknüpfung: Neu angelegte Partner lassen sich jetzt als Konzernmitglied verknüpfen.", "#/person/lunixo-ag/stammdaten-workflow/verknuepfung"],
      ["Finanzen: Offene Beträge rechnen Gutschriften richtig ab.", "#/management/finanzen/sammelfaktura"],
      "Weiterbildungs-Manager: Gesamtkosten lassen sich mit Cent-Beträgen eingeben. Löschen einer Karte im Profil klappt auch bei offenem Workflow, und unbekannte Links führen zum HRM Dashboard statt ins Leere.",
      "Maklervereinbarung: Jeder Partner hat jetzt seinen eigenen Entwurf, und die Signaturen lassen sich erst nach der Dokumentenfreigabe freigeben. Ein leerer Fälligkeitsmonat lässt die Seite nicht mehr hängen, und Beträge wie „1200.50“ werden richtig gelesen.",
      ["Stammdaten Workflow: Der Schritt Verknüpfung öffnet jetzt auch bei neu angelegten Partnern und den Demo-Kunden.", "#/person/claudio-winmakler-80025/stammdaten-workflow/verknuepfung"],
      ["Weiterbildungs-Manager: Gemeinsam angemeldete Teilnehmer werden einzeln geführt, und eine Verschiebung ins nächste Jahr meldet niemanden doppelt an.", "#/management/hrm/weiterbildungs-manager"],
      ["Kalender: „Homeoffice neu beantragen“ funktioniert wieder, und gespeicherte Arbeitszeit blockiert das Speichern nicht mehr.", "#/home/planner/kalender"],
      "Mitarbeiter: Speichern in den Stammdaten verschiebt niemanden mehr in eine andere Abteilung, das Organigramm erlaubt keine doppelte Mitgliedschaft, und umbenannte Abteilungen erscheinen sofort in allen Auswahllisten.",
      "Chat und E-Mail: Hochgeladene Dateien landen im gewählten Ordner, und gelöschte Nachrichten sind in der Übersicht nicht mehr lesbar. „Aktualisieren“ im Postfach löscht keine gesendeten Mails mehr.",
      "Plausibilitäts Check: Bereiche erscheinen nicht mehr doppelt.",
      ["Mitarbeitergespräche: HRM Dashboard und Zeitübersicht zeigen jetzt dasselbe aktuelle Gespräch wie die Liste.", "#/management/hrm/gespraeche"],
      "Beschäftigungsverhältnis Workflow: Unvollständige Organigramm-Zuordnungen (ohne Abteilung oder Rolle) werden vor dem Speichern angezeigt, statt still verloren zu gehen. Datumsfelder lassen sich wieder leeren.",
      "Dienstverhältnis auflösen: Die Zuordnungen im Organigramm enden genau am Ende-Datum, auch bei später beginnenden Zuordnungen.",
      "Kalender: Bereits eingetragene Arbeitszeit wird bei Homeoffice-Zeiten nicht mehr doppelt gezählt.",
      "Alle Demo-Kontaktdaten sind jetzt erfundene Adressen und Nummern.",
      "Kommentar-Modus: Kommentare gehen nicht mehr verloren, wenn die Verbindung kurz weg ist. Sie werden gesendet, sobald sie wieder steht; bis dahin zeigt die Leiste unten „Änderungen nicht gesendet“.",
      "Kommentar-Modus: Rückgängig nach dem Löschen stellt jetzt auch die Antworten wieder her, und nach Esc im Kommentarfeld lassen sich sofort neue Kommentare setzen.",
      "Kommentar-Modus: Der Knopf unten links ist jetzt nur noch ein rundes Symbol (Sprechblase). Ein Klick darauf oder die Taste C startet den Modus wie bisher.",
    ],
  },
  {
    datum: "17.12.2026",
    titel: "Kommentar-Modus",
    punkte: [
      ["Admin → Kommentare: In einem neuen Browser (oder Inkognito-Fenster) fragt die Seite jetzt nach Name und Zugangscode, bevor die Kommentare erscheinen.", "#/home/admin/kommentare"],
      "Neu: Kommentar-Modus. Unten links auf „Kommentieren“ klicken (oder Taste C), Namen und Zugangscode eingeben und dann auf eine beliebige Stelle im Prototyp klicken, um dort einen Kommentar zu setzen. Kommentare lassen sich beantworten und als erledigt markieren; Esc beendet den Modus.",
      ["Neu: Home → Admin → Kommentare. Hier stehen alle Kommentare; „Seite öffnen“ führt direkt zur kommentierten Stelle.", "#/home/admin/kommentare"],
      ["Partner Julia Atkinson: Test neuer Farben für Navigation, Hintergrund und Kopfzeilen. Unten in der Mitte lassen sich je sechs Varianten umschalten.", "#/person/julia-atkinson/stammdaten"],
      ["Workflows: Die linke Kopfzeile hat jetzt runde Ecken und dieselbe Höhe wie die Kopfzeile daneben.", "#/person/julia-atkinson/workflows-to-dos"],
    ],
  },
  {
    datum: "16.12.2026",
    titel: "Dashboards, Termine und Navigation",
    punkte: [
      "Release Notes: Wo es passt, führt „Seite öffnen“ jetzt direkt zur betreffenden Seite (in einem neuen Browser-Tab).",
      ["E-Mail: Der geöffnete Ordner ist jetzt über die ganze Breite hervorgehoben, die Zähler stehen in einem hellen Kreis. Die Werkzeugleiste bleibt immer einzeilig – bei wenig Platz werden aus den Beschriftungen Symbole (Name beim Darüberfahren).", "#/home/kommunikation/e-mail"],
      ["Partner-Stammdaten: Die Kopfzeilen von Navigation und Inhalt sind testweise dunkel mit weißer Schrift, für besseren Kontrast.", "#/person/julia-atkinson/stammdaten"],
      ["Weiterbildungs-Termine: Sie haben jetzt dasselbe Termin-Fenster und dieselbe Terminoberfläche wie alle anderen Termine (Lerninhalte, Dokumentation, Datei-Upload). IDD Stunden eintragen und die Lernerfolgskontrolle sind von dort erreichbar.", "#/home/planner/kalender"],
      ["Planner-Dashboard: Ein Klick auf einen Termin im Tageskalender öffnet zuerst das Termin-Fenster (Details, Terminoberfläche öffnen, Bearbeiten, Löschen). Weiterbildungen erscheinen dort jetzt auch. „Verträge im Bestand“ führt zu Mein Bereich → Bestand.", "#/home/planner/dashboard"],
      ["Abteilungs-Tabs: Dritte Navigation mit Dokumente · Notizen · Mail · Workflows; jede Abteilung hat ein eigenes Notizbuch. Der Tab-Text springt nicht mehr.", "#/abteilung/kundenberater"],
      "Tabs oben: Wenn nicht alle Platz haben, bleiben die zuletzt benutzten sichtbar – eine neu geöffnete Abteilung verdrängt nicht mehr die vorherige.",
      ["Kalender: Die Pfeile und „Heute“ reagieren jetzt sichtbar auf die Maus.", "#/home/planner/dashboard"],
      ["Interne Termine: Sie öffnen sich jetzt als Tab bei ihrem Besitzer – Termine einer Abteilung (z. B. IT-Management, Unternehmensführung) im Abteilungs-Tab, alle anderen internen Termine und Versicherertermine im Tab Winter (Management).", "#/home/planner/kalender"],
      ["Abteilungs-Tabs: Die zweite Navigation hat jetzt dasselbe Aussehen wie bei Partnern.", "#/abteilung/kundenberater"],
      ["Termine: Jeder Kalender-Termin hat Details (Typ, Kunde, Teilnehmer, Ort / Teams, Reise) und öffnet sich als eigener Tab beim Kunden – mit Besprechungsthemen, Dokumentation, Datei-Upload und „Termin abschließen“.", "#/home/planner/kalender"],
      "Termin-Typen: Beratung, Kundenmeeting, Schadenbesichtigung, Versicherertermin und Interner Termin.",
      ["Bestand: neue Listen für Versicherer und Verträge.", "#/home/bestand/versicherer"],
      ["Partner-Dashboard: Verträge und Prämie, Abonnement, begleiteter Prozess, Plausibilitätscheck, Workflows / To-Dos / Termine und Team Winter auf einen Blick.", "#/person/julia-atkinson/dashboard"],
      ["Planner-Dashboard: eigenes Profil, Controlling, Weiterbildungsstunden und der heutige Kalender. Mit ‹ Heute › blättert man durch die Tage.", "#/home/planner/dashboard"],
      "Gefilterte Inhalte: Unter Verträge zeigen Dokumente, Notizen, Mail und Workflows nur Vertragsinhalte. Ein Klick auf die Filter-Bubble zeigt wieder alles.",
      "Navigation merkt sich die Position: Jeder Bereich und jeder Tab öffnet sich dort, wo man ihn verlassen hat. Der Planner startet beim ersten Mal im Kalender.",
      "Partnerkarte mit neuem Avatar und Kontaktkarten im Figma-Design; Planner-Menü mit gruppierten Punkten; korrigierte Tab-Ränder.",
      ["Neu: Home → Admin → Release Notes. Hier steht ab jetzt bei jedem Update, was sich geändert hat.", "#/home/admin/release-notes"],
    ],
  },
];
