/**
 * Home → Admin → Release Notes: what changed in the prototype, in plain German for the client.
 * Every push live adds an entry at the top (newest first).
 */
export type Release = { datum: string; titel: string; punkte: string[] };

export const RELEASES: Release[] = [
  {
    datum: "16.12.2026",
    titel: "Dashboards, Termine und Navigation",
    punkte: [
      "Termine: Jeder Kalender-Termin hat Details (Typ, Kunde, Teilnehmer, Ort / Teams, Reise) und öffnet sich als eigener Tab beim Kunden – mit Besprechungsthemen, Dokumentation, Datei-Upload und „Termin abschließen“.",
      "Termin-Typen: Beratung, Kundenmeeting, Schadenbesichtigung, Versicherertermin und Interner Termin.",
      "Bestand: neue Listen für Versicherer und Verträge.",
      "Partner-Dashboard: Verträge und Prämie, Abonnement, begleiteter Prozess, Plausibilitätscheck, Workflows / To-Dos / Termine und Team Winter auf einen Blick.",
      "Planner-Dashboard: eigenes Profil, Controlling, Weiterbildungsstunden und der heutige Kalender. Mit ‹ Heute › blättert man durch die Tage.",
      "Gefilterte Inhalte: Unter Verträge zeigen Dokumente, Notizen, Mail und Workflows nur Vertragsinhalte. Ein Klick auf die Filter-Bubble zeigt wieder alles.",
      "Navigation merkt sich die Position: Jeder Bereich und jeder Tab öffnet sich dort, wo man ihn verlassen hat. Der Planner startet beim ersten Mal im Kalender.",
      "Partnerkarte mit neuem Avatar und Kontaktkarten im Figma-Design; Planner-Menü mit gruppierten Punkten; korrigierte Tab-Ränder.",
      "Neu: Home → Admin → Release Notes. Hier steht ab jetzt bei jedem Update, was sich geändert hat.",
    ],
  },
  {
    datum: "14.12.2026",
    titel: "Mitarbeiter-Profil neu geordnet",
    punkte: [
      "Beschäftigungsdaten bündeln die Daten aus Wino 1 (Allgemeine Daten, Überstundenpauschale, Urlaub und Zeitkonto, Arbeitszeitmodelle, Personalnummer).",
      "Organigramm im Profil: eigener Workflow für Abteilungen sowie Über mich & Kompetenzen. Die eigene Karte ist blau hervorgehoben.",
      "Mitarbeiter entfernen (Offboarding) mit Datum; Mitarbeiter ohne Abteilung werden markiert.",
      "Verbesserungen in Kalender, Chat und Navigation.",
    ],
  },
  {
    datum: "11.12.2026",
    titel: "Kalender-Prüfungen, Notizbuch und Weiterbildungs-Manager",
    punkte: [
      "Arbeitszeit und Homeoffice: Fehler werden klar angezeigt (rote Markierung, Hinweis beim Feld, Fehlerkarte). Die 6-Stunden-Pausenregel wird geprüft.",
      "Bestehendes Homeoffice ist im Arbeitszeit-Fenster gesperrt und als Info sichtbar.",
      "Notizbuch hinter jedem Menüpunkt „Notizen“: Ordner, Suche, Filter, direktes Bearbeiten, Dateien, Termine und To-Dos.",
      "Weiterbildungs-Manager: Weiterbildungen anlegen, Teilnehmer einladen, Kosten aufteilen, Lernerfolgskontrolle mit eigenen Fragen.",
      "Maklermandat: Einfache Person zu Interessent umwandeln; „Vereinbarung erstellen“ mit drei Varianten.",
      "Neue Haupt-Tabs im Figma-Design; zu viele Menüpunkte rutschen automatisch in „Mehr“.",
    ],
  },
  {
    datum: "04.12.2026",
    titel: "Chat, HRM-Module, Weiterbildung und Wissen",
    punkte: [
      "Chat für alle: Einzel- und Gruppenchats, Favoriten, Suche, Nachrichten bearbeiten / anheften / löschen, Personen und Partner taggen, Dateien und Emojis.",
      "Mitarbeiter-Tab mit Modulen: Arbeitszeit & Kalender, Zeitübersichten, Reiselisten, Beantragungen, Weiterbildung, MA Gespräche u. a.",
      "HRM-Listen: Zeitübersichten, Reisen (Kilometergeld und Diäten nach österreichischem Recht), Weiterbildung mit IDD-Stunden, Mitarbeitergespräche.",
      "E-Mail: Antworten, Weiterleiten, Senden planen, Anhänge, Tags und Kontextmenü.",
      "Wissen: Organigramm für alle Mitarbeiter mit Suche nach Personen und Kompetenzen; Weiterbildungsangebote mit Anmeldung.",
      "Organisation → Marketing: Profilfotos hochladen und ersetzen.",
      "Dienstverhältnis auflösen mit eigenem Workflow.",
    ],
  },
  {
    datum: "30.11.2026",
    titel: "Forderungen neu gestaltet",
    punkte: [
      "Kennzahlen-Karten für Rechnungsbetrag, Zahlungseingang und Ausstehend.",
      "Einheitliche Tabellen für alle Forderungen, mit klarem Status für noch nicht versendete Rechnungen.",
    ],
  },
  {
    datum: "23.11.2026",
    titel: "Beschäftigung und Organisation",
    punkte: [
      "Mitarbeiter: Beschäftigung mit Dienstverhältnis, Arbeitszeit & Entgelt und Organigramm-Zuordnung (mit Datum).",
      "Management → Organisation: Mail-Postfächer, Telefonie, Tokens & Schlüssel, Hardware & Software.",
      "Alle Kontaktdaten des Teams sind im öffentlichen Prototyp anonymisiert.",
    ],
  },
  {
    datum: "20.11.2026",
    titel: "Mitarbeiter, HRM und Partner-Kommunikation",
    punkte: [
      "Mitarbeiter anlegen und eigener Mitarbeiter-Tab mit Profil, Inventar und Kooperation.",
      "HRM mit dem echten Makler-Winter-Team, Organigramm-Einstellungen und Berechtigungen.",
      "Bestand → Kunden als Liste; nach fertiger Maklervereinbarung wird ein Partner zum Kunden.",
      "Partner anlegen: Plausibilitätscheck mit Such-Animation.",
      "Partner-Kommunikation (E-Mail) und ein neuer Verlauf mit Filtern.",
      "Kommentare bei HRM-Anträgen.",
    ],
  },
  {
    datum: "15.11.2026",
    titel: "Kalender, Homeoffice und Mobile",
    punkte: [
      "Kalender mit Homeoffice-Anträgen, Arbeitszeit und Benachrichtigungen bei Entscheidungen.",
      "HRM-Anträge und eigene Listen in Mein Bereich.",
      "Maklervereinbarung vollständig: Signaturen, Kommunikationsdaten, Honorar und Dokumente – auch für Unternehmen.",
      "Mobile Version: Kalender und Kontakte am Handy, Wischen zwischen Tagen.",
      "Links können einen Kalendertag öffnen.",
    ],
  },
  {
    datum: "05.11.2026",
    titel: "Home und Dokumentenverwaltung",
    punkte: [
      "Home-Bereich und erstes Partner-Dashboard.",
      "Rechnungen korrigieren; Rechnungsversand getrennt nach Mail und Post.",
      "Dokumentenverwaltung (DMS): Ordner nach Regeln, ein gemeinsamer Upload, Berechtigungen und Spaces.",
    ],
  },
  {
    datum: "23.10.2026",
    titel: "Forderungen, Mein Bereich und Unternehmen",
    punkte: [
      "Honorar-Forderungen mit Schritten, Statusspalten und Filtern.",
      "Mein Bereich mit eigenen Forderungen; Benachrichtigungs-Widget rechts.",
      "Stammdaten für Unternehmen, Konzernstruktur und Familien-Verknüpfungen.",
      "Partner anlegen mit WICO-Abgleich.",
    ],
  },
  {
    datum: "25.09.2026",
    titel: "Personenprofil und Honorar-Monatsablauf",
    punkte: [
      "Freigaben als eigene Seite mit Aufgaben, Kommentaren und Verlauf.",
      "Personenprofil mit Stammdaten und Workflows.",
      "Honorar pro Monat: Status zu Rechnungen, Datenträger, Rechnungsversand, Offene Posten, Inkasso und ein Testmodus.",
    ],
  },
  {
    datum: "09.09.2026",
    titel: "Erste Version",
    punkte: ["Erster Prototyp mit dem Honorar-Workflow.", "Jede Seite hat einen eigenen Link zum Teilen."],
  },
];
