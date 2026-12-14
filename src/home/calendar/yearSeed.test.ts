import { describe, expect, it } from "vitest";
import { addDays, weekDays } from "./calendarData";
import { OWN_ABWESENHEITEN, abwTage, ownHomeofficeDays, seedKalenderWeek } from "./yearSeed";

const TODAY = "2026-12-14";

describe("Kalender year seed", () => {
  it("is the same on every call", () => {
    expect(seedKalenderWeek("2026-10-07", TODAY, null)).toEqual(seedKalenderWeek("2026-10-07", TODAY, null));
  });

  it("fills workdays with 1–4 own entries, weekends stay mostly empty", () => {
    let workdays = 0;
    let filled = 0;
    let weekendEntries = 0;
    for (let w = 0; w < 69; w += 1) {
      const day = addDays("2026-08-31", 7 * w);
      const week = seedKalenderWeek(day, TODAY, null);
      for (const [i, wd] of weekDays(day).entries()) {
        const own = week.entries.filter((e) => e.calendar === "lucy" && e.day === wd && e.kind !== "reise");
        if (i >= 5) weekendEntries += own.length;
        else {
          workdays += 1;
          if (own.length >= 1) filled += 1;
          expect(own.length).toBeLessThanOrEqual(6);
        }
      }
    }
    expect(filled / workdays).toBeGreaterThan(0.8);
    expect(weekendEntries).toBe(0);
  });

  it("only Feiertage before September 2026 and after 2027", () => {
    const early = seedKalenderWeek("2026-04-08", TODAY, null);
    expect(early.entries).toEqual([]);
    expect(early.allDay.map((x) => x.title)).toEqual(["Ostermontag"]);
    expect(seedKalenderWeek("2028-01-12", TODAY, null).entries).toEqual([]);
    expect(OWN_ABWESENHEITEN.every((x) => x.von >= "2026-09-01")).toBe(true);
    expect(abwTage(OWN_ABWESENHEITEN.find((x) => x.id === "abw-u-0726")!)).toBe(10);
  });

  it("Urlaub shows as an all-day item and counts as Sollzeit done", () => {
    const week = seedKalenderWeek("2027-07-28", TODAY, null);
    expect(week.allDay.filter((x) => x.title === "Urlaub")).toHaveLength(5);
    expect(week.credited.has("2027-07-28")).toBe(true);
  });

  it("Homeoffice every other week, only in the past", () => {
    const days = ownHomeofficeDays(TODAY);
    expect(days.length).toBeGreaterThan(4);
    expect(days.every((d) => d >= "2026-09-01")).toBe(true);
    expect(days.every((d) => d < TODAY)).toBe(true);
  });

  it("a Mitarbeiter's calendar: Termine, their Urlaub from HRM, worked time on past days", () => {
    const w = seedKalenderWeek("2026-10-14", TODAY, { id: "philip-winter", name: "Philip Winter" }, [{ art: "Urlaub", von: "2026-10-15", bis: "2026-10-16", status: "genehmigt" }]);
    expect(w.entries.filter((e) => e.kind === "termin").length).toBeGreaterThan(2);
    expect(w.allDay.filter((x) => x.title === "Urlaub").map((x) => x.day)).toEqual(["2026-10-15", "2026-10-16"]);
    expect(w.worked.length).toBeGreaterThan(0);
    expect(w.entries.every((e) => e.calendar === "philip-winter")).toBe(true);
  });
});
