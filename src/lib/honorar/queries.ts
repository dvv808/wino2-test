import type { Fee, HonorarState, OpenItem, Partner } from "../../types/honorar";

export function partnerOf(state: HonorarState, id: string) {
  return state.partners.find((partner) => partner.id === id);
}

export function monthOf(state: HonorarState, id: string) {
  return state.months.find((month) => month.id === id);
}

export function activeMonth(state: HonorarState) {
  return state.months.find((month) => !month.closed) ?? state.months[state.months.length - 1];
}

export function feesOfMonth(state: HonorarState, monthId: string) {
  return state.fees.filter((fee) => fee.month === monthId);
}

/** Direct debits (Abbucher) of a month. */
export function abbucherFees(state: HonorarState, monthId: string) {
  return feesOfMonth(state, monthId).filter((fee) => fee.paymentMethod === "Abbucher");
}

/** The Infinity sync is done once no direct debit of the month is waiting for its result any more. */
export function abbucherSynced(state: HonorarState, monthId: string) {
  const fees = abbucherFees(state, monthId);
  return fees.length > 0 && fees.every((fee) => fee.paymentStatus !== "open_before_due");
}

/** Invoices (Zahlart Rechnung) of a month that were not paid in time. A failed direct debit is never a reminder case. */
/** The mail of this invoice did not arrive; it is sent by post instead. */
export function mailFailed(fee: Fee) {
  return Boolean(fee.mailFailed) || fee.invoiceStatus === "send_failed";
}

export function reminderCandidates(state: HonorarState, monthId: string) {
  return feesOfMonth(state, monthId).filter(
    (fee) => fee.paymentMethod === "Rechnung" && fee.invoiceStatus === "sent" && fee.paymentStatus !== "paid",
  );
}

/**
 * A fee belongs in Offene Posten as soon as its invoice is out and it is not paid:
 * overdue fees of any month, and fees of earlier months that are still waiting for their (new) due date.
 */
export function isOpenItemFee(state: HonorarState, fee: Fee) {
  if (fee.hiddenOpen || fee.settledVia || fee.paymentStatus === "paid") return false;
  if (fee.paymentStatus === "unpaid" || fee.paymentStatus === "handed_to_op") return true;
  return fee.invoiceStatus === "sent" && fee.month < state.today.slice(0, 7) && fee.dueDate < state.today;
}

/**
 * A month's Rechnung fees share one Zahlungsziel: as soon as one open invoice of the month is past its due
 * date (unpaid, handed to Inkasso, or already reminded), the whole month reads "Offen nach Zahlungsziel" -
 * never a mix of "vor" and "nach" within the same month.
 */
export function rechnungOverdue(fees: Fee[]) {
  return fees.some(
    (fee) =>
      fee.paymentMethod === "Rechnung" &&
      (fee.paymentStatus === "unpaid" || fee.paymentStatus === "handed_to_op" || Boolean(fee.reminderSentAt)),
  );
}

/** The four Rechnungsversand steps of a month, in order. */
export const RECHNUNGSVERSAND_STEPS = ["data", "carrier", "dispatch", "reminders"] as const;
export type RechnungsversandStep = (typeof RECHNUNGSVERSAND_STEPS)[number];

/** Which Rechnungsversand steps of a month are finished. */
export function rechnungsversandDone(state: HonorarState, monthId: string): Record<RechnungsversandStep, boolean> {
  const month = monthOf(state, monthId);
  if (!month) return { data: false, carrier: false, dispatch: false, reminders: false };
  const tabs = month.dispatchDone ?? {};
  return {
    data: month.steps.data,
    carrier: month.steps.dataCarrier,
    // Rechnungsversand is Fertig once Plausibilitätscheck, Mail-Versand and Post-Versand are each marked Fertig.
    dispatch: month.steps.dispatch || Boolean(tabs.check && tabs.mail && tabs.post),
    // Zahlungserinnerungen is Fertig once Mail and Post are each marked Fertig.
    reminders: month.closed || Boolean(month.remindersDone?.mail && month.remindersDone?.post),
  };
}

/** A fee is settled once it is paid in full (not over) or closed through Inkasso. */
export function feeSettled(fee: Fee) {
  return Boolean(fee.settledVia) || (fee.paymentStatus === "paid" && fee.paid <= fee.amount);
}

/** Status of a month is done when every invoice of the month is settled. */
export function monthStatusDone(state: HonorarState, monthId: string) {
  const fees = feesOfMonth(state, monthId);
  return fees.length > 0 && fees.every(feeSettled);
}

/** A month is finished only when Rechnungsversand is through and nothing of the month is still open. */
export function monthFinished(state: HonorarState, monthId: string) {
  const done = rechnungsversandDone(state, monthId);
  return RECHNUNGSVERSAND_STEPS.every((step) => done[step]) && monthStatusDone(state, monthId);
}

export function previousFees(state: HonorarState, monthId: string) {
  const [year, month] = monthId.split("-").map(Number);
  const previous = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
  return feesOfMonth(state, previous);
}

export function actionNeeded(fee: Fee) {
  return fee.paymentStatus === "unpaid";
}

export function statusKpis(fees: Fee[]) {
  const needed = fees.filter(actionNeeded).length;
  const done = fees.filter((fee) => fee.paymentStatus === "paid" || fee.paymentStatus === "handed_to_op").length;
  return { needed, done };
}

/** What is still owed on a fee: nothing once it is settled (paid, or closed by a Gutschrift), else amount − paid. */
export function openOf(fee: Fee) {
  return fee.paymentStatus === "paid" ? 0 : Math.max(0, fee.amount - fee.paid);
}

/** Rechnungsbetrag, Zahlungseingang and what is still open (a Gutschrift settles without a payment). */
export function totals(fees: Fee[]) {
  const due = fees.reduce((sum, fee) => sum + fee.amount, 0);
  const paid = fees.reduce((sum, fee) => sum + fee.paid, 0);
  const open = fees.reduce((sum, fee) => sum + openOf(fee), 0);
  return { due, paid, open };
}

export function missingFields(fee: Fee, partner?: Partner) {
  const missing: string[] = [];
  if (!partner?.address.trim()) missing.push("address");
  if (!fee.servicePeriod.trim()) missing.push("servicePeriod");
  if (!fee.amount) missing.push("amount");
  if (fee.paymentMethod === "Abbucher" && !partner?.bankAccount?.trim()) missing.push("bankAccount");
  return missing;
}

export function incompleteFees(state: HonorarState, monthId: string) {
  return feesOfMonth(state, monthId).filter((fee) => missingFields(fee, partnerOf(state, fee.partnerId)).length > 0);
}

export function checklistReady(state: HonorarState) {
  return state.checklist.count && state.checklist.sum && state.checklist.banks;
}

export function dispatchMismatches(fee: Fee, partner?: Partner) {
  if (!fee.bmd || !partner) return [];
  const gaps: Array<"amount" | "address" | "email" | "servicePeriod"> = [];
  if (fee.bmd.amount !== fee.amount) gaps.push("amount");
  if (fee.bmd.address !== partner.address) gaps.push("address");
  if (fee.invoiceStatus !== "send_failed" && fee.bmd.email !== partner.email) gaps.push("email");
  if (fee.bmd.servicePeriod !== fee.servicePeriod) gaps.push("servicePeriod");
  return gaps;
}

export function monthCloseBlocked(state: HonorarState, monthId: string) {
  const month = monthOf(state, monthId);
  const fees = feesOfMonth(state, monthId);
  const reasons: string[] = [];
  if (!month?.bmdDataLoaded) reasons.push("BMD-Daten geladen");
  if (fees.some((fee) => dispatchMismatches(fee, partnerOf(state, fee.partnerId)).length > 0)) {
    reasons.push("keine Abweichungen");
  }
  if (fees.some((fee) => fee.invoiceStatus !== "sent" && fee.invoiceStatus !== "send_failed")) {
    reasons.push("alle versendet");
  }
  if (fees.some((fee) => fee.invoiceStatus === "send_failed")) reasons.push("kein fehlgeschlagener Versand");
  return reasons;
}

export function openItemsNeedingAction(items: OpenItem[]) {
  return items.filter((item) => item.status === "no_reminder" || item.status === "reminder_overdue");
}

export function openSingleInvoices(state: HonorarState) {
  return state.singleInvoices.filter((invoice) => invoice.status === "open");
}

export function advisorOpenItems(state: HonorarState) {
  return state.openItems.filter((item) => {
    if (item.status === "done") return false;
    const partner = partnerOf(state, item.partnerId);
    if (state.role === "advisor") return partner?.advisor === "Mike Bennett";
    if (state.role === "head") return partner?.department === "Beratung & Service";
    return true;
  });
}

export function historyFor(state: HonorarState, refType: string, refId: string) {
  return state.history
    .filter((entry) => entry.refType === refType && entry.refId === refId)
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp));
}

export function partnerHistory(state: HonorarState, partnerId: string) {
  const feeIds = state.fees.filter((fee) => fee.partnerId === partnerId).map((fee) => fee.id);
  const itemIds = state.openItems.filter((item) => item.partnerId === partnerId).map((item) => item.id);
  const correctionIds = state.corrections.filter((entry) => entry.partnerId === partnerId).map((entry) => entry.id);
  const invoiceIds = state.singleInvoices.filter((entry) => entry.partnerId === partnerId).map((entry) => entry.id);
  return state.history
    .filter(
      (entry) =>
        (entry.refType === "fee" && feeIds.includes(entry.refId)) ||
        (entry.refType === "openItem" && itemIds.includes(entry.refId)) ||
        (entry.refType === "correction" && correctionIds.includes(entry.refId)) ||
        (entry.refType === "singleInvoice" && invoiceIds.includes(entry.refId)),
    )
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp));
}
