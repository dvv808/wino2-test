import { useState } from "react";
import { isOpenItemFee } from "../lib/honorar/queries";
import { useWorkflow } from "../workflow";
import { useHonorar } from "./store";
import { StatusTable } from "./StatusStep";
import { StatCards, type StatFilter, HnKicker } from "./ui";

/**
 * Offene Posten: the same table as Sammelfaktura (Status zu Rechnungen), filtered to the invoices that are or were
 * an Offener Posten. There are no actions in the rows: the 3-dots menu opens "Info zur Rechnung", where the
 * Kundenberater is contacted and the correction is decided.
 * `followToSingleInvoice` is accepted for Mein Bereich, which embeds this page; nothing follows from here any more.
 */
export function OpenItemsPage(_props: { followToSingleInvoice?: boolean } = {}) {
  const { finanzenMonth } = useWorkflow();
  const { state } = useHonorar();
  // "Offen" is selected by default, so the table starts out showing only open items.
  const [stat, setStat] = useState<StatFilter>("open");

  const openFees = state.fees.filter((fee) => isOpenItemFee(state, fee));
  // Closed items: invoices that were paid late (after a reminder or after two months).
  const doneFees = state.fees.filter((fee) => (fee.paymentStatus === "paid" && fee.paidLate) || fee.settledVia);
  const fees = stat === "open" ? openFees : stat === "done" ? doneFees : [...openFees, ...doneFees];

  return (
    <section className="freigaben hn-panel hn-status">
      <HnKicker>Honorarverrechnung</HnKicker>
      <p className="hn-month">{finanzenMonth.slice(0, 4)}</p>
      <h2 className="hn-h2 hn-status-title">Offene Posten</h2>

      <StatusTable
        fees={fees}
        stats={<StatCards open={openFees.length} done={doneFees.length} unit="Zahlungen" value={stat} onChange={setStat} />}
        label="Offene Posten"
      />
    </section>
  );
}
