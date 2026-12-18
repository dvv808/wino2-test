import { usePendingAction } from "../search/commands";
import { photoOf } from "../manager/hrmTeam";
import { ScopeBar, scopeMatches, type AppScope } from "./ScopeBar";
import { mePhoto } from "../photos";
import boxArchiv from "../assets/mailbox/archiv.svg";
import boxArchivGesendet from "../assets/mailbox/archiv-gesendet.svg";
import boxAusgang from "../assets/mailbox/ausgang.svg";
import boxCc from "../assets/mailbox/cc.svg";
import boxChevron from "../assets/mailbox/chevron.svg";
import boxEingang from "../assets/mailbox/eingang.svg";
import boxEntwuerfe from "../assets/mailbox/entwuerfe.svg";
import boxGesendet from "../assets/mailbox/gesendet.svg";
import boxNameMail from "../assets/mailbox/name-mail.svg";
import boxPostbox from "../assets/mailbox/postbox.svg";
import boxSpam from "../assets/mailbox/spam.svg";
import { useState } from "react";
import { TEAM, isEmployee, member } from "../manager/hrmTeam";
import { firmenMail } from "../manager/infrastruktur";
import { Snackbar } from "../ui";
import { MailContextMenu, RenameDialog, ReplyBox, attachmentItems, type AttachmentAction, type ComposeMode, type Draft, type MailFile, type MailMenuAction } from "./MailCompose";
import { MAIL_UPLOAD, UploadWizard } from "../chat/ChatFiles";
import { MAIL_DOMAIN } from "../manager/hrmTeam";
import { bewerbungOf } from "../manager/bewerber";
import { getBox, setBox, useMailVersion } from "./mailStore";
import mSendPlan from "../assets/mail/send-plan.svg";
import * as a from "../assets/index";
import { ConstructionArt } from "../mein-bereich/MeinBereichView";
import { ContextMenu, Icon } from "../ui";
import { FilePreview } from "./cards";
import { useWorkflow } from "../workflow";
import { ShelfBody } from "./ProfileShelf";
import { getPartner } from "./partners";
import { REISEPASS_MAIL, partnerMail } from "./versions";

/**
 * Partner → Kommunikation (Figma 6210:147241): the partner's E-Mails without the mailbox side nav of the Figma
 * (Eingang, Archiv, Gesendete …). Here the usual side nav has two areas: E-Mail and Telefonie (still to come).
 */

type Channel = "email" | "telefonie";
export type Sender = { name: string; mail: string; photo?: string };
type Attachment = { name: string; type: "pdf" | "jpg"; docTyp?: string };
type Message = {
  id: string;
  from: Sender;
  to: Sender[];
  cc?: Sender[];
  bcc?: Sender[];
  day: string;
  time: string;
  long: string;
  body: string[];
  attachment?: Attachment;
  /** Written in the reply box (rich text). */
  html?: string;
  /** Senden planen: when it goes out. */
  scheduled?: string;
  /** Files attached in the reply box (DMS upload / Aus Spaces / carried over). */
  files?: MailFile[];
};
/** Mailbox flags (right-click menu): archived, archived as sent, deleted; `outbox`: started by the user (Neue Email). */
type Thread = { id: string; subject: string; tags: string[]; unread: boolean; event?: boolean; messages: Message[]; archived?: boolean; archivedSent?: boolean; deleted?: boolean; outbox?: boolean };

const LUCY: Sender = { name: "Julia Atkinson", mail: "juli.a31v661@makler-w1nter.demo", get photo() { return mePhoto(a.empLucy); } };
/** Hands customers over to the logged-in user herself (she cannot hand them to herself). */
const PHILIP: Sender = { name: "Philip Winter", mail: "phil.w33x448@makler-w1nter.demo", photo: photoOf("Philip Winter") };
const CHRISTINE: Sender = { name: "Gertrud Badura", mail: "gert.b89q820@makler-w1nter.demo", photo: a.empChristine };
const ANNA: Sender = { name: "Julia Heigl", mail: "juli.h78q526@makler-w1nter.demo", photo: a.reqAnna };

const DISCLAIMER =
  "Disclaimer: Diese E-Mail und jegliche Anhänge sind vertraulich und ausschließlich für den/die genannten Adressaten bestimmt. Sollten Sie nicht der vorgesehene Empfänger sein, ist jegliche Offenlegung, Vervielfältigung, Weiterleitung oder Nutzung des Inhalts dieser E-Mail unzulässig. Bitte informieren Sie den Absender umgehend und löschen Sie diese E-Mail. Wir weisen darauf hin, dass die Sicherheit von Übertragungen per E-Mail nicht gewährleistet werden kann und bitten um Ihr Verständnis.";

export { partnerMail };

/**
 * The Reisepass mail: Ash Atkinson's only mail, and the first mail of every partner created in Partner anlegen
 * (once a mail address is entered): the partner sends the Reisepass to the Kundenberaterin.
 */
function reisepassThreads(partner: Sender, time = "10:15"): Thread[] {
  const first = partner.name.split(" ")[0];
  return [
    {
      id: "t1",
      subject: REISEPASS_MAIL.subject,
      tags: ["#Reisepass", "#Dokumente"],
      unread: true,
      messages: [
        {
          id: "m1",
          from: partner,
          to: [LUCY],
          day: "heute",
          time,
          long: `Heute, ${time}`,
          attachment: { name: REISEPASS_MAIL.file(partner.name), type: "jpg", docTyp: "Reisepass" },
          body: ["Hallo Julia,", "wie besprochen schicke ich dir meinen Reisepass im Anhang.", `Danke und liebe Grüße, ${first}`],
        },
      ],
    },
  ];
}

/** Downloads the attachment: the scan page as a real file of its type (JPG via a canvas, else the page as is). */
async function downloadAttachment(file: Attachment) {
  let href: string = a.docPage1;
  if (file.type === "jpg") {
    const img = new Image();
    img.src = a.docPage1;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
    href = canvas.toDataURL("image/jpeg", 0.9);
  }
  const link = document.createElement("a");
  link.href = href;
  link.download = file.type === "jpg" ? file.name : file.name.replace(/\.pdf$/i, ".png");
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** A customer writing to a Mitarbeiter (made up, fake domain). */
const KUNDE: Sender = { name: "Karin Gruber", mail: "k.gruber@kunde-beispiel.demo" };

/**
 * A Mitarbeiter's own inbox (Mitarbeiter tab → Kommunikation): internal mails from HR, colleagues and the
 * Geschäftsführung plus one customer mail, all addressed to them.
 */
function ownThreads(me: Sender): Thread[] {
  const first = me.name.split(" ")[0];
  const sign = (who: Sender) => ["Liebe Grüße,", who.name, "Makler Winter"];
  // The customer handover comes from the logged-in user; in her own inbox it comes from Philip Winter.
  const giver = me.name === LUCY.name ? PHILIP : LUCY;
  const giverFirst = giver.name.split(" ")[0];
  return [
    {
      id: "t1",
      subject: "Urlaubsantrag genehmigt",
      tags: ["#HR", "#Urlaub"],
      unread: true,
      messages: [
        { id: "o1", from: ANNA, to: [me], day: "heute", time: "08:52", long: "Heute, 08:52", body: [`Hallo ${first},`, "dein Urlaubsantrag wurde genehmigt und ist im Kalender eingetragen. Bitte stimme deine Vertretung noch mit dem Team ab.", ...sign(ANNA)] },
      ],
    },
    {
      id: "t2",
      subject: "Kundenübergabe Familie Gruber",
      tags: ["#Übergabe", "@Makler_Winter"],
      unread: false,
      messages: [
        { id: "o2b", from: me, to: [giver], day: "Mi", time: "14:05", long: "Mittwoch, 14:05", body: [`Hallo ${giverFirst},`, "danke, ich melde mich diese Woche noch bei Familie Gruber und stelle mich vor.", `Liebe Grüße, ${first}`] },
        { id: "o2a", from: giver, to: [me], day: "Mi", time: "10:18", long: "Mittwoch, 10:18", attachment: { name: "Uebergabe_Gruber.pdf", type: "pdf" }, body: [`Hallo ${first},`, "ab nächster Woche übernimmst du die Betreuung von Familie Gruber. Im Anhang findest du die Übergabe mit allen offenen Punkten.", ...sign(giver)] },
      ],
    },
    {
      id: "t3",
      subject: "Frage zu meiner Polizze",
      tags: ["#Kunde"],
      unread: true,
      messages: [
        { id: "o3", from: KUNDE, to: [me], day: "Di", time: "16:40", long: "Dienstag, 16:40", body: [`Guten Tag ${me.name},`, "ich habe eine Frage zur Verlängerung meiner Haushaltsversicherung. Können wir dazu nächste Woche telefonieren?", "Freundliche Grüße, Karin Gruber"] },
      ],
    },
    {
      id: "t4",
      subject: "Einladung: Team-Meeting Freitag",
      tags: ["#Team"],
      unread: false,
      event: true,
      messages: [
        { id: "o4", from: CHRISTINE, to: [me], day: "Di", time: "09:15", long: "Dienstag, 09:15", body: [`Hallo ${first},`, "am Freitag um 09:00 Uhr treffen wir uns zum Team-Meeting im Besprechungsraum Schladming. Themen: Jahresplanung und offene Schäden.", ...sign(CHRISTINE)] },
      ],
    },
    {
      id: "t5",
      subject: "Neue Gehaltsabrechnung verfügbar",
      tags: ["#HR"],
      unread: false,
      messages: [
        { id: "o5", from: ANNA, to: [me], day: "Mo", time: "07:30", long: "Montag, 07:30", attachment: { name: "Gehaltsabrechnung_November.pdf", type: "pdf" }, body: [`Hallo ${first},`, "deine Gehaltsabrechnung für November ist da. Du findest sie im Anhang und in deinen Dokumenten.", ...sign(ANNA)] },
      ],
    },
  ];
}

/** The HR shared mailbox (HRM → Mail, hr@): applications, sick notes, ÖGK, payroll questions; answers go out as HR. */
export const HR_BOX: Sender = { name: "HR-Management", mail: "hr@makler-w1nter.demo" };
const BEWERBER: Sender = { name: "Markus Leitner", mail: "m.leitner@bewerbung-beispiel.demo" };
const OEGK: Sender = { name: "ÖGK Dienstgeberservice", mail: "dienstgeber@oegk-beispiel.demo" };
const LOHN: Sender = { name: "Lohnbüro Steiermark", mail: "service@lohnbuero-beispiel.demo" };

function hrThreads(me: Sender): Thread[] {
  const sign = ["Liebe Grüße,", "Julia Heigl", "HR-Management · Makler Winter"];
  return [
    {
      id: "t1",
      subject: "Bewerbung als Kundenberater (m/w/d)",
      tags: ["#Bewerbung", "#Kundenberater"],
      unread: true,
      messages: [
        { id: "h1", from: BEWERBER, to: [me], day: "heute", time: "09:12", long: "Heute, 09:12", attachment: { name: "Lebenslauf_Markus_Leitner.pdf", type: "pdf" }, body: ["Sehr geehrte Damen und Herren,", "mit großem Interesse habe ich Ihre Ausschreibung als Kundenberater gelesen. Im Anhang finden Sie meinen Lebenslauf und meine Zeugnisse. Über eine Einladung zu einem persönlichen Gespräch freue ich mich sehr.", "Mit freundlichen Grüßen, Markus Leitner"] },
      ],
    },
    {
      id: "t2",
      subject: "Krankmeldung",
      tags: ["#Krankenstand"],
      unread: true,
      messages: [
        { id: "h2", from: CHRISTINE, to: [me], day: "heute", time: "07:41", long: "Heute, 07:41", attachment: { name: "Arbeitsunfaehigkeitsmeldung.pdf", type: "pdf" }, body: ["Hallo HR-Team,", "ich bin heute und morgen krank geschrieben. Die Arbeitsunfähigkeitsmeldung ist im Anhang. Meine Termine habe ich im Kalender schon an die Vertretung übergeben.", "Liebe Grüße, Gertrud"] },
      ],
    },
    {
      id: "t3",
      subject: "Anmeldebestätigung Dienstnehmer",
      tags: ["#ÖGK", "#Anmeldung"],
      unread: false,
      messages: [
        { id: "h3", from: OEGK, to: [me], day: "gestern", time: "15:20", long: "Gestern, 15:20", attachment: { name: "Anmeldebestaetigung_OEGK.pdf", type: "pdf" }, body: ["Sehr geehrte Dienstgeberin, sehr geehrter Dienstgeber,", "die Anmeldung Ihres Dienstnehmers wurde verarbeitet. Die Bestätigung finden Sie im Anhang.", "Mit freundlichen Grüßen, ÖGK Dienstgeberservice"] },
      ],
    },
    {
      id: "t4",
      subject: "Frage zur Pendlerpauschale",
      tags: ["#Personalverrechnung"],
      unread: false,
      messages: [
        { id: "h4b", from: me, to: [PHILIP], day: "Mi", time: "11:02", long: "Mittwoch, 11:02", body: ["Hallo Philip,", "für die Pendlerpauschale brauchen wir nur den Ausdruck aus dem Pendlerrechner. Bitte schick ihn uns bis Monatsende, dann ist er in der nächsten Abrechnung drin.", ...sign] },
        { id: "h4a", from: PHILIP, to: [me], day: "Mi", time: "09:30", long: "Mittwoch, 09:30", body: ["Hallo HR,", "ich bin umgezogen und pendle jetzt weiter. Was braucht ihr von mir für die Pendlerpauschale?", "Danke, Philip"] },
      ],
    },
    {
      id: "t5",
      subject: "Lohnverrechnung Dezember: Unterlagen",
      tags: ["#Personalverrechnung", "#Lohnbüro"],
      unread: false,
      messages: [
        { id: "h5", from: LOHN, to: [me], day: "Di", time: "14:12", long: "Dienstag, 14:12", body: ["Liebes HR-Team,", "bitte sendet uns die Stunden, Krankenstände und Änderungen für Dezember bis zum 20. Danach erstellen wir die Abrechnungen inklusive Weihnachtsremuneration.", "Freundliche Grüße, Lohnbüro Steiermark"] },
      ],
    },
    {
      id: "t6",
      subject: "Weiterbildungszertifikat IDD Modul 2",
      tags: ["#Weiterbildung", "#IDD"],
      unread: false,
      messages: [
        { id: "h6", from: LUCY, to: [me], day: "Mo", time: "08:05", long: "Montag, 08:05", attachment: { name: "Zertifikat_IDD_Modul2.pdf", type: "pdf" }, body: ["Hallo,", "anbei mein Zertifikat für IDD Modul 2 (4 Stunden). Die Einreichung ist auch in Wino unter Weiterbildung.", "Liebe Grüße, Julia"] },
      ],
    },
  ];
}

/** ISO day moved by n days. */
const shift = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
/** "02.12." + long form for a day (ISO) in a Bewerber mail. */
const dayOf = (iso: string, time: string) => {
  const [y, m, d] = iso.split("-");
  return { day: `${d}.${m}.`, time, long: `${d}.${m}.${y}, ${time}` };
};

/**
 * A Bewerber's mailbox (Mitarbeiter tab → Mail of a Bewerber): the correspondence between their private address
 * and HR (Julia Heigl), following the application in bewerber.ts: Bewerbung, Eingangsbestätigung, Einladung zum
 * Gespräch, Schnuppertag, Angebot, Evidenz. Newest thread first.
 */
function bewerberThreads(me: Sender): Thread[] {
  const b = bewerbungOf(me.name);
  const first = me.name.split(" ")[0];
  const last = me.name.split(" ").pop() ?? me.name;
  const sign = ["Liebe Grüße,", ANNA.name, "HR-Management · Makler Winter"];
  if (!b || !b.position) {
    return [
      {
        id: "t1",
        subject: "Ihre Bewerbung bei Makler Winter: Unterlagen",
        tags: ["#Bewerbung"],
        unread: false,
        messages: [
          { id: "b1", from: ANNA, to: [me], day: "heute", time: "09:30", long: "Heute, 09:30", body: [`Hallo ${first},`, "danke für dein Interesse an Makler Winter. Damit wir deine Bewerbung prüfen können, schick uns bitte deinen Lebenslauf und deine letzten Zeugnisse.", ...sign] },
        ],
      },
    ];
  }
  const out: Thread[] = [];
  const g = b.gespraech;
  if (b.status === "Angebot gelegt")
    out.push({
      id: "t-angebot",
      subject: `Angebot: ${b.position}`,
      tags: ["#Bewerbung", "#Angebot"],
      unread: true,
      messages: [
        { id: "a2", from: me, to: [ANNA], ...dayOf("2026-12-08", "18:12"), body: [`Hallo Frau Heigl,`, "danke für das Angebot. Ich habe noch eine Frage zum Eintrittsdatum: Wäre auch der 07.01. möglich? Ich gebe Ihnen bis Freitag Bescheid.", `Liebe Grüße, ${first}`] },
        { id: "a1", from: ANNA, to: [me], ...dayOf("2026-12-01", "10:05"), attachment: { name: `Angebot_${last}.pdf`, type: "pdf" }, body: [`Hallo ${first},`, `wie besprochen findest du im Anhang unser Angebot für die Stelle ${b.position}. Bitte gib uns bis ${b.schrittAm.split("-").reverse().join(".")} Bescheid.`, ...sign] },
      ],
    });
  if (b.status === "Schnuppertag")
    out.push({
      id: "t-schnupper",
      subject: "Einladung zum Schnuppertag",
      tags: ["#Bewerbung", "#Schnuppertag"],
      unread: true,
      event: true,
      messages: [
        { id: "s2", from: me, to: [ANNA], ...dayOf("2026-12-05", "07:48"), body: ["Hallo Frau Heigl,", "vielen Dank, ich komme sehr gerne. Ich bin um 08:00 Uhr im Büro Schladming.", `Liebe Grüße, ${first}`] },
        { id: "s1", from: ANNA, to: [me], ...dayOf("2026-12-04", "14:20"), attachment: { name: `Einladung_Schnuppertag_${last}.pdf`, type: "pdf" }, body: [`Hallo ${first},`, `wir laden dich am ${b.schrittAm.split("-").reverse().join(".")} zu einem Schnuppertag im ${b.abteilung} ein. Wir starten um 08:00 Uhr in der Oberen Klaus 244 in Schladming.`, ...sign] },
      ],
    });
  if (b.status === "Vorgemerkt")
    out.push({
      id: "t-evidenz",
      subject: "Ihre Bewerbung: in Evidenz",
      tags: ["#Bewerbung", "#Evidenz"],
      unread: false,
      messages: [
        { id: "v1", from: ANNA, to: [me], ...dayOf("2026-10-14", "11:00"), body: [`Hallo ${first},`, "danke für das gute Gespräch. Derzeit haben wir keine passende Stelle frei, wir halten deine Bewerbung aber gerne in Evidenz und melden uns im Jänner wieder bei dir.", ...sign] },
      ],
    });
  if (g)
    out.push({
      id: "t-gespraech",
      subject: `Einladung zum ${g.art}`,
      tags: ["#Bewerbung", "#Gespräch"],
      unread: g.status === "offen",
      event: true,
      messages: [
        { id: "g2", from: me, to: [ANNA], ...dayOf(shift(g.am, -9), "08:15"), body: ["Hallo Frau Heigl,", "der Termin passt mir sehr gut, ich freue mich auf das Gespräch.", `Liebe Grüße, ${first}`] },
        { id: "g1", from: ANNA, to: [me], ...dayOf(shift(g.am, -10), "16:40"), body: [`Hallo ${first},`, `danke für deine Bewerbung als ${b.position}. Wir möchten dich gerne kennenlernen und laden dich zum ${g.art} am ${g.am.split("-").reverse().join(".")} um 10:00 Uhr ins Büro Schladming ein. Passt dir der Termin?`, ...sign] },
      ],
    });
  out.push({
    id: "t-bewerbung",
    subject: `Bewerbung als ${b.position}`,
    tags: ["#Bewerbung", `#${b.quelle.replace(/\s+/g, "")}`],
    unread: b.status === "Neu",
    messages: [
      ...(b.status === "Neu"
        ? []
        : [{ id: "e2", from: ANNA, to: [me], ...dayOf(b.eingang, "15:02"), body: [`Hallo ${first},`, "vielen Dank für deine Bewerbung. Wir haben deine Unterlagen erhalten und melden uns in den nächsten Tagen bei dir.", ...sign] } as Message]),
      { id: "e1", from: me, to: [HR_BOX], ...dayOf(b.eingang, "09:24"), attachment: b.unterlagen[0] ? { name: b.unterlagen[0], type: "pdf" } : undefined, body: ["Sehr geehrte Damen und Herren,", `mit großem Interesse bewerbe ich mich als ${b.position} (${b.abteilung}). Im Anhang finden Sie meine Unterlagen. Über eine Einladung zu einem persönlichen Gespräch freue ich mich sehr.`, `Mit freundlichen Grüßen, ${me.name}`] },
    ],
  });
  return out;
}

function threadsFor(partner: Sender, partnerId: string, mailTime?: string): Thread[] {
  if (partnerId === "hr-box") return hrThreads(partner);
  if (partnerId.startsWith("bw-")) return bewerberThreads(partner);
  if (partnerId.startsWith("ma-")) return ownThreads(partner);
  if (partnerId === "ash") return reisepassThreads(partner);
  if (mailTime) return reisepassThreads(partner, mailTime);
  const first = partner.name.split(" ")[0];
  const sign = (who: Sender) => ["Liebe Grüße,", who.name, "Makler Winter"];
  return [
    {
      id: "t1",
      subject: "Unterlagen zur Haushaltsversicherung",
      tags: ["#Haushalt", "@Makler_Winter"],
      unread: true,
      messages: [
        { id: "m1c", from: LUCY, to: [partner], day: "heute", time: "09:46", long: "Heute, 09:46", attachment: { name: "Haushaltsversicherung_Angebot.pdf", type: "pdf" }, body: [`Hallo ${first},`, "wie besprochen findest du im Anhang das Angebot zur Haushaltsversicherung. Bitte sieh es dir in Ruhe an und gib mir Bescheid, ob alles passt.", ...sign(LUCY)] },
        { id: "m1b", from: partner, to: [LUCY], day: "Mo", time: "16:20", long: "Montag, 16:20", body: ["Hallo Julia,", "danke für das Gespräch. Kannst du mir das Angebot noch per Mail schicken?", `Liebe Grüße, ${first}`] },
        { id: "m1a", from: LUCY, to: [partner], day: "Mo", time: "10:05", long: "Montag, 10:05", body: [`Hallo ${first},`, "ich habe mir deine Wohnsituation angesehen. Für die neue Wohnung empfehle ich eine Haushaltsversicherung. Melde dich gerne für einen Termin.", ...sign(LUCY)] },
      ],
    },
    {
      id: "t2",
      subject: "Frage zu meiner Bankverbindung",
      tags: ["#Bankverbindung"],
      unread: false,
      messages: [
        { id: "m2", from: partner, to: [LUCY], cc: [CHRISTINE], day: "Mi", time: "12:12", long: "Mittwoch, 12:12", body: ["Hallo Julia,", "ich habe ein neues Konto bei der Sparkasse Mondsee. Muss ich die neue IBAN irgendwo eintragen oder machst du das für mich?", `Danke und liebe Grüße, ${first}`] },
      ],
    },
    {
      id: "t3",
      subject: "Terminbestätigung Beratungsgespräch",
      tags: ["#Termin"],
      unread: true,
      messages: [
        { id: "m3b", from: partner, to: [CHRISTINE], day: "Di", time: "15:51", long: "Dienstag, 15:51", body: ["Hallo Frau Badura,", "der Termin passt mir gut, ich komme ins Büro.", `Liebe Grüße, ${first}`] },
        { id: "m3a", from: CHRISTINE, to: [partner], day: "Mi", time: "09:33", long: "Mittwoch, 09:33", body: [`Hallo ${first},`, "hiermit bestätige ich unser Beratungsgespräch am Freitag um 10:00 Uhr im Büro Mondsee.", ...sign(CHRISTINE)] },
      ],
    },
    {
      id: "t4",
      subject: "Einladung zum Kundenevent",
      tags: ["#Event", "@Makler_Winter"],
      unread: false,
      event: true,
      messages: [
        { id: "m4", from: ANNA, to: [partner], day: "Di", time: "17:33", long: "Dienstag, 17:33", body: [`Hallo ${first},`, "wir freuen uns, dich zu unserem Kundenevent am 05.12. in Mondsee einzuladen. Bitte gib uns bis Ende November Bescheid, ob du dabei bist.", ...sign(ANNA)] },
      ],
    },
    {
      id: "t5",
      subject: "Monatliches Update",
      tags: ["#Newsletter"],
      unread: false,
      messages: [
        { id: "m5", from: LUCY, to: [partner], day: "Di", time: "11:54", long: "Dienstag, 11:54", attachment: { name: "Update_November.pdf", type: "pdf" }, body: [`Hallo ${first},`, "hier findest du die neuesten Updates und Informationen aus unserem Unternehmen.", ...sign(LUCY)] },
      ],
    },
  ];
}

function Avatar({ who, size = 40 }: { who: Sender; size?: number }) {
  // Figma "Profile Avatar": Winter (internal) = the person's photo; Extern = the light green disc with initials.
  const photo = who.photo || (isInternal(who) ? photoOf(who.name) : "");
  if (photo)
    return (
      <span className="km-avatar" style={{ width: size, height: size }}>
        <img src={photo} alt="" />
        <i className="km-online" />
      </span>
    );
  const initials = who.name
    .split(/[\s.@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span className="km-avatar extern" style={{ width: size, height: size }} title={`${who.name} (extern)`}>
      {initials}
    </span>
  );
}

const DISPLAY_MAIL = (who: Sender) => who.mail;

type FolderId = "eingang" | "postbox" | "cc" | "spam" | "entwuerfe" | "ausgang" | "gesendet" | "geplant" | "archiv" | "archivGesendet";
/** The mailbox folders, in their Figma groups (Eingang …, Entwürfe, Ausgang / Gesendete, Archiv). */
const FOLDERS: { id: FolderId; label: string; icon: string }[][] = [
  [
    { id: "eingang", label: "Eingang", icon: boxEingang },
    { id: "postbox", label: "Eingang Postbox", icon: boxPostbox },
    { id: "cc", label: "Eingang CC, BCC", icon: boxCc },
    { id: "spam", label: "Eingang Spam", icon: boxSpam },
  ],
  [{ id: "entwuerfe", label: "Entwürfe", icon: boxEntwuerfe }],
  [
    { id: "ausgang", label: "Ausgang", icon: boxAusgang },
    { id: "gesendet", label: "Gesendete", icon: boxGesendet },
    { id: "geplant", label: "Senden geplant", icon: mSendPlan },
  ],
  [
    { id: "archiv", label: "Archiv Eingang", icon: boxArchiv },
    { id: "archivGesendet", label: "Archiv Gesendet", icon: boxArchivGesendet },
  ],
];
/** Which threads a folder holds (folders without a rule are empty for now). */
const FOLDER_RULE = (me: Sender): Partial<Record<FolderId, (t: Thread) => boolean>> => ({
  cc: (t) => !t.deleted && t.messages.some((m) => m.cc?.some((c) => c.name === me.name)),
  gesendet: (t) => !t.deleted && t.messages.some((m) => m.from.name === me.name && !m.scheduled),
  geplant: (t) => !t.deleted && t.messages.some((m) => m.scheduled),
  archiv: (t) => !t.deleted && Boolean(t.archived),
  archivGesendet: (t) => !t.deleted && Boolean(t.archivedSent),
});

/**
 * `own`: a Mitarbeiter's own Kommunikation mirrored in their Mitarbeiter tab (their Firmen-Mail, same mailbox UI);
 * without it the page shows the open partner file's Kommunikation.
 */
export function KommunikationPage({
  own,
  home,
  box,
  applicant,
  scope,
}: {
  own?: Sender;
  home?: boolean;
  box?: string;
  applicant?: boolean;
  /** Partner file opened from an app (Verträge …): only that app's mails while the bubble is on. */
  scope?: AppScope;
} = {}) {
  useMailVersion();
  const workflow = useWorkflow();
  const personName = own?.name ?? workflow.personName;
  const [channel, setChannel] = useState<Channel>("email");
  const [folder, setFolder] = useState<FolderId>("eingang");

  if (home && own) {
    // Home → Kommunikation → E-Mail: the main mailbox with its folders (Figma 7096:85560).
    const boxId = box ?? `ma-${own.name}`;
    const all = mailboxThreads(own, boxId, undefined, false);
    const rule = FOLDER_RULE(own);
    const count = (id: FolderId) => (id === "eingang" ? all.filter((t) => INBOX(t) && t.unread).length : rule[id] ? all.filter(rule[id]!).length : 0);
    const current = FOLDERS.flat().find((f) => f.id === folder)!;
    return (
      <ShelfBody>
        <aside className="pp-side km-box-side">
          <header className="km-box-head">
            <span className="km-box-avatar">{own.photo ? <img src={own.photo} alt="" /> : null}</span>
            <span className="km-box-who">
              <span className="km-box-name">
                <img src={boxNameMail} alt="" width={22} height={13} />
                <strong>{own.name}</strong>
                <img src={boxChevron} alt="" width={36} height={28} className="km-box-chev" />
              </span>
              <small>{own.mail}</small>
            </span>
          </header>
          <nav className="km-box-folders" aria-label="Postfach">
            {FOLDERS.map((group, i) => (
              <div className="km-box-group" key={i}>
                {group.map((f) => {
                  const n = count(f.id);
                  return (
                    <button type="button" key={f.id} className={`km-box-folder${folder === f.id ? " active" : ""}`} aria-current={folder === f.id} onClick={() => setFolder(f.id)}>
                      <img src={f.icon} alt="" width={24} height={24} />
                      <span>{f.label}</span>
                      {n > 0 ? <b className="km-box-count">{n}</b> : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>
        <main className="pp-main km-main">
          {folder === "eingang" || rule[folder] ? (
            <Mailbox key={folder} partner={own} partnerId={boxId} reisepass={false} only={folder === "eingang" ? undefined : rule[folder]} commands={!box} />
          ) : (
            <section className="mb-empty km-tba">
              <h1>{current.label}</h1>
              <p>In diesem Ordner liegen keine E-Mails.</p>
            </section>
          )}
        </main>
      </ShelfBody>
    );
  }

  return (
    <ShelfBody>
      <aside className="pp-side">
        <header className="pp-side-head og-side-head">
          <span className="og-side-avatar">
            <Icon src={a.moduleCommunication} size={24} />
          </span>
          <span className="pp-side-title">
            <strong>Kommunikation</strong>
            <small>{personName}</small>
          </span>
        </header>
        <div className="pp-side-search">
          <Icon src={a.searchDark} size={18} />
          Suchen...
        </div>
        <button type="button" className={channel === "email" ? "pp-area open" : "pp-area"} onClick={() => setChannel("email")}>
          <span className="pp-area-label">
            <Icon src={a.mail} size={18} />
            E-Mail
          </span>
        </button>
        <button type="button" className={channel === "telefonie" ? "pp-area open" : "pp-area"} onClick={() => setChannel("telefonie")}>
          <span className="pp-area-label">
            <Icon src={a.phone} size={18} />
            Telefonie
          </span>
        </button>
      </aside>
      <main className="pp-main km-main">
        {channel === "email" ? (
          own ? (
            own.mail ? <Mailbox partner={own} partnerId={`${applicant ? "bw" : "ma"}-${own.name}`} reisepass={false} /> : <NoMail />
          ) : (
            <EmailView scope={scope} />
          )
        ) : (
          <section className="mb-empty km-tba">
            <ConstructionArt />
            <h1>Seite noch im Aufbau</h1>
            <p>Telefonie wird noch erstellt und wird veröffentlicht sobald sie fertig entwickelt wurde.</p>
          </section>
        )}
      </main>
    </ShelfBody>
  );
}

function EmailView({ scope }: { scope?: AppScope }) {
  const { personName, sections, filePartnerId, versions } = useWorkflow();
  const mail = partnerMail(sections);
  const created = Boolean(getPartner(filePartnerId).createdAt);
  // A new partner's Reisepass mail arrives at the time its Verlauf records.
  const mailTime = created ? versions.find((v) => v.place.app === "kommunikation")?.time ?? "10:15" : undefined;
  const reisepass = filePartnerId === "ash" || created;
  if (!mail) return <NoMail />;
  return <Mailbox partner={{ name: personName, mail }} partnerId={filePartnerId} mailTime={mailTime} reisepass={reisepass} scope={scope} />;
}

function NoMail() {
  return (
    <section className="mb-empty km-tba">
      <h1>Noch keine E-Mail-Adresse hinterlegt</h1>
      <p>Kommunikation ist verfügbar, sobald in den Stammdaten eine E-Mail-Adresse angelegt ist.</p>
    </section>
  );
}

/** Inbox (Eingang): everything but deleted, archived and the user's own new mails (those live in Gesendete / Senden geplant). */
const INBOX = (t: Thread) => !t.deleted && !t.archived && !t.archivedSent && !t.outbox;
const boxKey = (partnerId: string, mailTime?: string) => `${partnerId}|${mailTime ?? ""}`;
function seedThreads(partner: Sender, partnerId: string, mailTime: string | undefined, reisepass: boolean): Thread[] {
  return threadsFor(partner, partnerId, mailTime).map((t) => (t.id === (reisepass ? "t1" : "t2") ? { ...t, unread: false } : t));
}
/** The mailbox's threads (shared store): the same for every folder of this mailbox. */
function mailboxThreads(partner: Sender, partnerId: string, mailTime: string | undefined, reisepass: boolean): Thread[] {
  return getBox<Thread>(boxKey(partnerId, mailTime), () => seedThreads(partner, partnerId, mailTime, reisepass));
}

function Mailbox({
  partner,
  partnerId,
  mailTime,
  reisepass,
  only,
  scope,
  commands,
}: {
  scope?: AppScope;
  /** Takes "mail an …" from the Schnellsuche (Julia Atkinson's own inbox). */
  commands?: boolean;
  partner: Sender;
  partnerId: string;
  mailTime?: string;
  reisepass: boolean;
  /** A mailbox folder (Home → E-Mail): only these threads. */
  only?: (thread: Thread) => boolean;
}) {
  const filePartnerId = partnerId;
  useMailVersion();
  const key = boxKey(filePartnerId, mailTime);
  const all = mailboxThreads(partner, filePartnerId, mailTime, reisepass);
  const setThreads = (fn: (list: Thread[]) => Thread[]) => setBox(key, fn(getBox<Thread>(key, () => [])));
  const visible = only ?? INBOX;
  const threads = all
    .filter(visible)
    .filter((t) => scopeMatches(scope, `${t.subject} ${t.tags.join(" ")} ${t.messages.map((m) => m.body.join(" ")).join(" ")}`));
  const [selected, setSelected] = useState<string>(() => (threads.some((t) => t.id === (reisepass ? "t1" : "t2")) ? (reisepass ? "t1" : "t2") : threads[0]?.id ?? ""));
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [open, setOpen] = useState<string[]>(["t3"]);
  const current = threads.find((t) => t.id === selected) ?? threads[0];
  const unread = threads.filter((t) => t.unread).length;
  // The logged-in user writes: in an own inbox that is its owner, in a partner file the user (Julia Atkinson).
  // A Bewerber's mailbox is run by HR (Julia Heigl).
  const me: Sender = filePartnerId.startsWith("ma-") ? partner : filePartnerId.startsWith("bw-") ? ANNA : LUCY;
  const [compose, setCompose] = useState<{ mode: ComposeMode; threadId?: string; n: number; files?: MailFile[]; to?: Sender[]; subject?: string } | null>(null);
  // Schnellsuche "mail an …": a new mail with the recipient (and Betreff) filled in, in Julia Atkinson's own inbox only.
  usePendingAction(
    "mail",
    (action) => setCompose({ mode: "new", n: Date.now(), to: action.to?.mail ? [action.to] : undefined, subject: action.subject }),
    Boolean(commands),
  );
  const [renameFile, setRenameFile] = useState<{ threadId: string; msgId: string; index: number; name: string } | null>(null);
  const [ablegen, setAblegen] = useState<File | null>(null);
  const [menu, setMenu] = useState<{ threadId: string; x: number; y: number } | null>(null);
  const [snack, setSnack] = useState<{ message: string; tone?: "ok" | "error"; undo?: () => void } | null>(null);

  const select = (id: string) => {
    setSelected(id);
    setThreads((list) => list.map((t) => (t.id === id ? { ...t, unread: false } : t)));
  };
  const patch = (id: string, part: Partial<Thread>) => setThreads((list) => list.map((t) => (t.id === id ? { ...t, ...part } : t)));
  const toggleRead = () => current && patch(current.id, { unread: !current.unread });
  /** Moves a mail out of the list (archive, archive as sent, delete) with a Rückgängig snackbar. */
  const move = (thread: Thread, part: Partial<Thread>, message: string, tone: "ok" | "error" = "ok") => {
    const before = getBox<Thread>(key, () => []);
    patch(thread.id, part);
    if (thread.id === current?.id) setSelected(threads.find((t) => t.id !== thread.id)?.id ?? "");
    setSnack({ message, tone, undo: () => setBox(key, before) });
  };
  const archive = () => current && move(current, { archived: true }, "E-Mail wurde in den Ordner: Archiv verschoben.");
  const openCompose = (mode: ComposeMode, threadId?: string, files?: MailFile[]) => {
    if (threadId) select(threadId);
    setCompose({ mode, threadId: mode === "new" ? undefined : threadId ?? current?.id, n: Date.now(), files });
  };
  /** A message's attachments: the seeded one plus files sent from the reply box. */
  const filesOf = (m: Message): MailFile[] => [...(m.attachment ? [asMailFile(m.attachment)] : []), ...(m.files ?? [])];
  /** ⋮ of an attachment in a received mail (extern: Herunterladen / Ablegen; intern: Umbenennen … In Spaces anzeigen). */
  const onAttachment = async (action: AttachmentAction, thread: Thread, m: Message, index: number, file: MailFile) => {
    const att: Attachment = { name: file.name, type: /^image\//.test(file.mime) || /\.jpe?g$/i.test(file.name) ? "jpg" : "pdf" };
    if (action === "ansehen") setPreview(att);
    else if (action === "download") {
      await downloadAttachment(att);
      setSnack({ message: "Anhang wurde heruntergeladen." });
    } else if (action === "ablegen") {
      const blob = await (await fetch(a.docPage1)).blob();
      setAblegen(new File([blob], file.name, { type: att.type === "jpg" ? "image/jpeg" : "application/pdf" }));
    } else if (action === "rename") setRenameFile({ threadId: thread.id, msgId: m.id, index, name: file.name });
    else if (action === "link") {
      const url = `${location.origin}${location.pathname}#/mein-bereich/mein-bereich/dokumente?datei=${encodeURIComponent(file.name)}`;
      void navigator.clipboard?.writeText(url);
      setSnack({ message: "Link zur Datei wurde kopiert." });
    } else if (action === "share") openCompose("new", undefined, [file]);
    else if (action === "spaces") location.hash = "#/mein-bereich/mein-bereich/dokumente";
  };
  /** Umbenennen of a received attachment: only in this mail. */
  const renameAttachment = (name: string) => {
    if (!renameFile) return;
    setThreads((list) =>
      list.map((t) =>
        t.id !== renameFile.threadId
          ? t
          : {
              ...t,
              messages: t.messages.map((m) => {
                if (m.id !== renameFile.msgId) return m;
                if (m.attachment && renameFile.index === 0) return { ...m, attachment: { ...m.attachment, name } };
                const offset = m.attachment ? 1 : 0;
                return { ...m, files: (m.files ?? []).map((f, i) => (i === renameFile.index - offset ? { ...f, name } : f)) };
              }),
            },
      ),
    );
    setRenameFile(null);
    setSnack({ message: "Anhang wurde umbenannt." });
  };
  const onMenu = (action: MailMenuAction, thread: Thread) => {
    if (action === "read") patch(thread.id, { unread: false });
    else if (action === "unread") patch(thread.id, { unread: true });
    else if (action === "reply" || action === "replyAll" || action === "forward") openCompose(action, thread.id);
    else if (action === "delete") move(thread, { deleted: true }, "E-Mail wurde gelöscht.", "error");
    else if (action === "archive") move(thread, { archived: true }, "E-Mail wurde in den Ordner: Archiv verschoben.");
    else if (action === "archiveSent") move(thread, { archivedSent: true }, "E-Mail wurde in den Ordner: Archiv Gesendet verschoben.");
    else if (action === "attachments") {
      const files = thread.messages.flatMap((m) => (m.attachment ? [m.attachment] : []));
      files.forEach((f) => void downloadAttachment(f));
      setSnack({ message: files.length === 1 ? "Anhang wurde heruntergeladen." : "Anhänge wurden heruntergeladen." });
    }
  };

  // ---------------- reply box
  const composeThread = compose?.threadId ? all.find((t) => t.id === compose.threadId) : undefined;
  const people = (list: Sender[]) => list.filter((p, i, arr) => p.mail !== me.mail && arr.findIndex((x) => x.mail === p.mail) === i);
  const initial = (): Omit<Draft, "html" | "text" | "files"> & { files?: MailFile[] } => {
    const last = composeThread?.messages[0];
    if (!compose || compose.mode === "new" || !last) return { to: compose?.to ?? [], cc: [], bcc: [], tags: [], subject: compose?.subject ?? (compose?.files?.length ? compose.files[0].name : ""), files: compose?.files };
    const sender = last.from.mail === me.mail ? last.to : [last.from];
    if (compose.mode === "reply") return { to: people(sender), cc: [], bcc: [], tags: composeThread.tags, subject: composeThread.subject };
    if (compose.mode === "replyAll") return { to: people([...sender, ...last.to]), cc: people(last.cc ?? []), bcc: [], tags: composeThread.tags, subject: composeThread.subject };
    // Weiterleiten carries the attachments along.
    return { to: [], cc: [], bcc: [], tags: composeThread.tags, subject: `WG: ${composeThread.subject}`, files: filesOf(last) };
  };
  const options: Sender[] = [
    ...people(all.flatMap((t) => t.messages.flatMap((m) => [m.from, ...m.to, ...(m.cc ?? [])]))),
    ...TEAM.filter(isEmployee)
      .filter((m) => m.name !== me.name)
      .map((m) => ({ name: m.name, mail: firmenMail(m) }))
      .filter((p) => p.mail),
  ].filter((p, i, arr) => arr.findIndex((x) => x.mail === p.mail) === i);
  const suggestions = composeThread
    ? people(composeThread.messages.flatMap((m) => [m.from, ...m.to])).map((p) => (member(p.name) ? `MA: ${p.name}` : p.name))
    : filePartnerId.startsWith("ma-")
      ? []
      : [partner.name];
  const signature = ["Liebe Grüße,", me.name, member(me.name) ? `${member(me.name)!.role} · Makler Winter` : "Makler Winter", me.mail];
  const send = (draft: Draft, scheduled?: { label: string }) => {
    if (!compose) return;
    const before = getBox<Thread>(key, () => []);
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const lines = draft.text.split("\n").map((l) => l.trim()).filter(Boolean);
    const quote = compose.mode === "forward" && composeThread ? ["---------- Weitergeleitete Nachricht ----------", `Von: ${composeThread.messages[0].from.name}`, ...composeThread.messages[0].body] : [];
    const msg: Message = {
      id: `m-${now.getTime()}`,
      from: me,
      to: draft.to,
      cc: draft.cc,
      bcc: draft.bcc,
      day: "heute",
      time,
      long: `Heute, ${time}`,
      body: [...lines, ...quote],
      html: draft.html + (quote.length ? `<p class="km-quote">${quote.join("<br>")}</p>` : ""),
      scheduled: scheduled?.label,
      files: draft.files.length ? draft.files : undefined,
    };
    if (composeThread && compose.mode !== "new") {
      setThreads((list) => list.map((t) => (t.id === composeThread.id ? { ...t, tags: draft.tags, unread: false, messages: [msg, ...t.messages] } : t)));
    } else {
      const id = `n-${now.getTime()}`;
      setThreads((list) => [{ id, subject: draft.subject.trim() || "(Kein Betreff)", tags: draft.tags, unread: false, outbox: true, messages: [msg] }, ...list]);
      if (visible({ id, subject: "", tags: [], unread: false, outbox: true, messages: [msg] })) setSelected(id);
    }
    setCompose(null);
    setSnack({ message: scheduled ? `E-Mail wird am ${scheduled.label} versendet.` : "E-Mail wurde gesendet.", undo: () => setBox(key, before) });
  };

  return (
    <section className="km-mail">
      <div className="km-toolbar">
        <label className="km-search">
          <img src={a.kmSearch} alt="" width={15} height={16} />
          <input placeholder="Suchen..." />
          <span className="km-search-filter">
            <img src={a.kmFilter} alt="" width={14} height={8} />
            Filter
          </span>
        </label>
        <span className="km-tools">
          <button type="button" title="Neue Email" onClick={() => openCompose("new")}>
            <img src={a.kmNewMail} alt="" width={26} height={19} />
            Neue Email
          </button>
          <button type="button" title="Aktualisieren" onClick={() =>
              // Only adds seed mails that are missing; sent, scheduled, archived and deleted state stays.
              setThreads((list) => {
                const have = new Set(list.map((t) => t.id));
                return [...list, ...seedThreads(partner, filePartnerId, mailTime, reisepass).filter((t) => !have.has(t.id))];
              })
            }>
            <span className="km-refresh">
              <img src={a.kmRefreshA} alt="" width={25} height={15} />
              <img src={a.kmRefreshB} alt="" width={15} height={15} />
            </span>
            Aktualisieren
          </button>
          <i className="km-sep" />
          <button type="button" title="Gelesen/Ungelesen" onClick={toggleRead}>
            <img src={a.kmRead} alt="" width={21} height={20} />
            Gelesen/Ungelesen
          </button>
          <button type="button" title="Archivieren" onClick={archive}>
            <img src={a.kmArchive} alt="" width={27} height={19} />
            Archivieren
          </button>
          <i className="km-sep" />
          <button type="button" title="Antworten" disabled={!current} onClick={() => openCompose("reply")}>
            <img src={a.kmReply} alt="" width={13} height={20} />
            Antworten
          </button>
          <button type="button" title="Allen Antworten" disabled={!current} onClick={() => openCompose("replyAll")}>
            <span className="km-reply-all">
              <img src={a.kmReplyAllA} alt="" width={12} height={19} />
              <img src={a.kmReplyAllB} alt="" width={12} height={19} />
            </span>
            Allen Antworten
          </button>
          <button type="button" title="Weiterleiten" disabled={!current} onClick={() => openCompose("forward")}>
            <img className="km-forward" src={a.kmForward} alt="" width={13} height={20} />
            Weiterleiten
          </button>
          <button type="button" className="km-kebab" aria-label="Mehr">
            <img src={a.kmKebab} alt="" width={4} height={21} />
          </button>
        </span>
      </div>

      <div className="km-body">
        <div className="km-list">
          <ScopeBar scope={scope} className="km-scope" />
          <div className="km-list-head">
            <span>
              {threads.length} {threads.length === 1 ? "E-Mail" : "E-Mails"}, {unread} ungelesen
            </span>
            <span className="km-list-ctrl">
              Sortieren
              <span className="km-disc">
                <img src={a.kmSortDisc} alt="" width={16} height={16} />
                <img className="km-disc-glyph" src={a.kmSortUp} alt="" width={5} height={7} />
              </span>
            </span>
            <span className="km-list-ctrl">
              Filter
              <span className="km-disc">
                <img src={a.kmFilterDisc} alt="" width={16} height={16} />
                <img className="km-disc-glyph wide" src={a.kmFilterLines} alt="" width={10} height={5} />
              </span>
            </span>
          </div>
          {threads.map((thread) => {
            const last = thread.messages[0];
            const active = thread.id === current?.id;
            const replies = thread.messages.length - 1;
            const expanded = open.includes(thread.id);
            const replied = thread.messages.some((m) => m.from.mail === partner.mail) && last.from.mail !== partner.mail;
            return (
              <div className="km-item-wrap" key={thread.id}>
                <button
                  type="button"
                  className={["km-item", active ? "active" : "", thread.unread ? "unread" : "", menu?.threadId === thread.id ? "menu" : ""].join(" ")}
                  onClick={() => select(thread.id)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenu({ threadId: thread.id, x: event.clientX, y: event.clientY });
                  }}
                >
                  <span className="km-item-top">
                    <strong>
                      {replied ? <img src={a.kmReplySmall} alt="" width={7} height={9} /> : null}
                      {last.from.name}
                    </strong>
                    {last.attachment ? <img className="km-clip" src={a.kmClip} alt="Anhang" width={13} height={7} /> : null}
                    {thread.event ? <img src={a.kmCalendar} alt="Termin" width={13} height={13} /> : null}
                  </span>
                  <span className="km-item-sub">
                    <b>{thread.subject}</b>
                    <small>
                      {last.day}, {last.time}
                    </small>
                  </span>
                  <span className="km-item-text">{(last.html || last.body.length < 2 ? last.body : last.body.slice(1)).join(" ")}</span>
                  {last.scheduled ? (
                    <span className="km-item-planned">
                      <img src={mSendPlan} alt="" width={16} height={16} />
                      Geplant: {last.scheduled}
                    </span>
                  ) : null}
                  {replies > 0 ? (
                    <span
                      className={expanded ? "km-replies open" : "km-replies"}
                      role="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpen((list) => (list.includes(thread.id) ? list.filter((id) => id !== thread.id) : [...list, thread.id]));
                      }}
                    >
                      {replies} {replies === 1 ? "Antwort" : "Antworten"}
                      <img src={a.kmChevron} alt="" width={9} height={5} />
                    </span>
                  ) : null}
                </button>
                {expanded
                  ? thread.messages.slice(1).map((m) => (
                      <button type="button" className="km-reply-item" key={m.id} onClick={() => select(thread.id)}>
                        <span className="km-item-top">
                          <strong>
                            <img src={a.kmReplySmall} alt="" width={7} height={9} />
                            {m.from.name}
                          </strong>
                          <small>
                            {m.day}, {m.time}
                          </small>
                        </span>
                        <span className="km-item-text">{m.body.slice(1).join(" ")}</span>
                      </button>
                    ))
                  : null}
              </div>
            );
          })}
        </div>

        <div className="km-read">
          {compose ? (
            <ReplyBox
              key={compose.n}
              mode={compose.mode}
              me={me}
              initial={initial()}
              options={options}
              suggestions={suggestions}
              signature={signature}
              onSend={send}
              onCancel={() => setCompose(null)}
            />
          ) : null}
          {compose?.mode === "new" ? null : current ? (
            current.messages.map((m) => (
              <article className="km-msg" key={m.id}>
                <header className="km-msg-head">
                  <Avatar who={m.from} />
                  <div className="km-msg-meta">
                    <h3>
                      <img src={a.kmReplySmall} alt="" width={9} height={11} />
                      {current.subject}
                      {m.attachment ? <img className="km-clip" src={a.kmClip} alt="" width={13} height={7} /> : null}
                    </h3>
                    <dl>
                      <dt>Von:</dt>
                      <dd>
                        <a href={`mailto:${m.from.mail}`}>{DISPLAY_MAIL(m.from)}</a>
                      </dd>
                      <dt>An:</dt>
                      <dd>{m.to.map((p) => <span key={p.mail}>{p.mail}</span>)}</dd>
                      {m.cc?.length ? (
                        <>
                          <dt>CC:</dt>
                          <dd>{m.cc.map((p) => <span key={p.mail}>{p.mail}</span>)}</dd>
                        </>
                      ) : null}
                      <dt>Tags:</dt>
                      <dd>{current.tags.map((t) => <span key={t}>{t}</span>)}</dd>
                    </dl>
                  </div>
                  <div className="km-msg-side">
                    <span>{m.long}</span>
                    <span className="km-round-row">
                      <button type="button" aria-label="Antworten" onClick={() => openCompose("reply")}>
                        <img src={a.kmRoundReply} alt="" width={26} height={26} />
                      </button>
                      <button type="button" aria-label="Allen Antworten" className="km-round" onClick={() => openCompose("replyAll")}>
                        <img src={a.kmRound} alt="" width={26} height={26} />
                        <img className="km-round-glyph a" src={a.kmReplyAllA} alt="" width={8} height={12} />
                        <img className="km-round-glyph b" src={a.kmReplyAllA} alt="" width={8} height={12} />
                      </button>
                      <button type="button" aria-label="Weiterleiten" onClick={() => openCompose("forward")}>
                        <img src={a.kmRoundForward} alt="" width={26} height={26} />
                      </button>
                      <button type="button" aria-label="Mehr" className="km-round">
                        <img src={a.kmRound} alt="" width={26} height={26} />
                        <img className="km-round-glyph dots" src={a.kmKebab} alt="" width={3} height={13} />
                      </button>
                    </span>
                  </div>
                </header>
                {filesOf(m).length ? (
                  <div className="km-attach-row">
                    {filesOf(m).map((f, i) => (
                      <AttachmentChip key={`${f.name}-${i}`} file={f} internal={isInternal(m.from)} onAction={(action) => void onAttachment(action, current, m, i, f)} />
                    ))}
                  </div>
                ) : null}
                <hr />
                {m.scheduled ? (
                  <p className="km-msg-planned">
                    <img src={mSendPlan} alt="" width={18} height={18} />
                    Geplant: wird am {m.scheduled} versendet
                  </p>
                ) : null}
                {m.html ? (
                  // Written in the reply box by the user (rich text, kept in this browser only).
                  <div className="km-msg-body" dangerouslySetInnerHTML={{ __html: m.html }} />
                ) : (
                  <div className="km-msg-body">
                    {m.body.map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>
                )}
                <p className="km-disclaimer">{DISCLAIMER}</p>
              </article>
            ))
          ) : (
            <p className="km-none">Keine E-Mails vorhanden.</p>
          )}
        </div>
        {preview ? (
          <FilePreview value={{ kind: "file", text: preview.name, type: preview.type, docTyp: preview.docTyp }} onClose={() => setPreview(null)} placeholder />
        ) : null}
      </div>
      {menu ? (
        <MailContextMenu
          at={{ x: menu.x, y: menu.y }}
          hasAttachments={Boolean(all.find((t) => t.id === menu.threadId)?.messages.some((m) => m.attachment))}
          onClose={() => setMenu(null)}
          onPick={(action) => {
            const thread = all.find((t) => t.id === menu.threadId);
            if (thread) onMenu(action, thread);
          }}
        />
      ) : null}
      {renameFile ? <RenameDialog name={renameFile.name} onClose={() => setRenameFile(null)} onSave={renameAttachment} /> : null}
      {ablegen ? (
        <UploadWizard
          context={MAIL_UPLOAD}
          file={ablegen}
          onClose={() => setAblegen(null)}
          onDone={(f) => {
            setAblegen(null);
            setSnack({ message: `Anhang wurde in Spaces abgelegt${f.path?.length ? `: ${f.path.join(" / ")}` : ""}.` });
          }}
        />
      ) : null}
      {snack ? <Snackbar key={snack.message + String(Date.now() % 1000)} message={snack.message} tone={snack.tone} onUndo={snack.undo ? () => (snack.undo?.(), setSnack(null)) : undefined} onClose={() => setSnack(null)} /> : null}
    </section>
  );
}

/**
 * Attachment of a mail (Figma 6404:16329): icon, name, type and "ansehen"; ⋮ = the Figma attachment menu – from an
 * external mail Herunterladen / Ablegen, from an internal one (Winter) Umbenennen, Link kopieren, Teilen, Herunterladen,
 * In Spaces anzeigen.
 */
function AttachmentChip({ file, internal, onAction }: { file: MailFile; internal: boolean; onAction: (action: AttachmentAction) => void }) {
  const jpg = /^image\//.test(file.mime) || /\.jpe?g$/i.test(file.name);
  return (
    <div className="km-attach">
      <span className="km-attach-icon">{jpg ? <img className="jpg" src={a.jpg} alt="" /> : <img src={a.kmPdf} alt="" />}</span>
      <span className="km-attach-copy">
        <strong>{file.name}</strong>
        <span>
          {jpg ? "JPG" : (/\.([a-z0-9]+)$/i.exec(file.name)?.[1] ?? "PDF").toUpperCase()}
          <button type="button" className="km-attach-open" onClick={() => onAction("ansehen")}>
            ansehen
          </button>
        </span>
      </span>
      <ContextMenu label="Anhang Aktionen" items={attachmentItems(internal).map((item) => ({ label: item.label, icon: item.icon, onSelect: () => onAction(item.id) }))} />
    </div>
  );
}

/** Winter (internal) senders have the company domain; everyone else is extern (Figma "Profile Avatar"). */
const isInternal = (who: Sender) => who.mail.toLowerCase().endsWith(`@${MAIL_DOMAIN}`);
const asMailFile = (att: Attachment): MailFile => ({ name: att.name, mime: att.type === "jpg" ? "image/jpeg" : "application/pdf", size: 240 * 1024 });
