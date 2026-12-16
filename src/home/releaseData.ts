/**
 * Home → Admin → Release Notes: what changed in the prototype, in plain German for the client.
 * Every push live adds an entry at the top (newest first). Wherever a point is about one page, give its deep link.
 */
/** A point is plain text, or `[text, link]` with the deep link (`#/…`) to the page it is about, so the client can check it with one click. */
export type ReleasePunkt = string | [text: string, link: string];
export type Release = { datum: string; titel: string; punkte: ReleasePunkt[] };

export const RELEASES: Release[] = [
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
  {
    datum: "14.12.2026",
    titel: "Mitarbeiter-Profil neu geordnet",
    punkte: [
      "Beschäftigungsdaten bündeln die Daten aus Wino 1 (Allgemeine Daten, Überstundenpauschale, Urlaub und Zeitkonto, Arbeitszeitmodelle, Personalnummer).",
      ["Organigramm im Profil: eigener Workflow für Abteilungen sowie Über mich & Kompetenzen. Die eigene Karte ist blau hervorgehoben.", "#/mitarbeiter/philip-winter"],
      "Mitarbeiter entfernen (Offboarding) mit Datum; Mitarbeiter ohne Abteilung werden markiert.",
      "Verbesserungen in Kalender, Chat und Navigation.",
    ],
  },
  {
    datum: "11.12.2026",
    titel: "Kalender-Prüfungen, Notizbuch und Weiterbildungs-Manager",
    punkte: [
      ["Arbeitszeit und Homeoffice: Fehler werden klar angezeigt (rote Markierung, Hinweis beim Feld, Fehlerkarte). Die 6-Stunden-Pausenregel wird geprüft.", "#/home/planner/kalender"],
      "Bestehendes Homeoffice ist im Arbeitszeit-Fenster gesperrt und als Info sichtbar.",
      ["Notizbuch hinter jedem Menüpunkt „Notizen“: Ordner, Suche, Filter, direktes Bearbeiten, Dateien, Termine und To-Dos.", "#/home/planner/notizblock"],
      ["Weiterbildungs-Manager: Weiterbildungen anlegen, Teilnehmer einladen, Kosten aufteilen, Lernerfolgskontrolle mit eigenen Fragen.", "#/management/hrm/weiterbildungs-manager"],
      ["Maklermandat: Einfache Person zu Interessent umwandeln; „Vereinbarung erstellen“ mit drei Varianten.", "#/person/julia-atkinson/maklermandat"],
      "Neue Haupt-Tabs im Figma-Design; zu viele Menüpunkte rutschen automatisch in „Mehr“.",
    ],
  },
  {
    datum: "04.12.2026",
    titel: "Chat, HRM-Module, Weiterbildung und Wissen",
    punkte: [
      ["Chat für alle: Einzel- und Gruppenchats, Favoriten, Suche, Nachrichten bearbeiten / anheften / löschen, Personen und Partner taggen, Dateien und Emojis.", "#/home/kommunikation/chat"],
      ["Mitarbeiter-Tab mit Modulen: Arbeitszeit & Kalender, Zeitübersichten, Reiselisten, Beantragungen, Weiterbildung, MA Gespräche u. a.", "#/mitarbeiter/philip-winter"],
      ["HRM-Listen: Zeitübersichten, Reisen (Kilometergeld und Diäten nach österreichischem Recht), Weiterbildung mit IDD-Stunden, Mitarbeitergespräche.", "#/management/hrm/zeit"],
      ["E-Mail: Antworten, Weiterleiten, Senden planen, Anhänge, Tags und Kontextmenü.", "#/home/kommunikation/e-mail"],
      ["Wissen: Organigramm für alle Mitarbeiter mit Suche nach Personen und Kompetenzen; Weiterbildungsangebote mit Anmeldung.", "#/home/wissen/organigramm"],
      ["Organisation → Marketing: Profilfotos hochladen und ersetzen.", "#/management/organisation/marketing"],
      "Dienstverhältnis auflösen mit eigenem Workflow.",
    ],
  },
];
