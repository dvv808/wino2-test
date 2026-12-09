import { describe, expect, it } from "vitest";
import { seedAntraege, blockedReason, decide, forDay, nextBlock, parseTime, remove, saveDay, sollzeit, startBlocks, total, validate, fieldErrors, PAUSE_TEXT, INVALID_TEXT, seedNextWeek, type HomeofficeBlock } from "./homeoffice";

const NOW = "2026-11-09T09:00:00.000Z";
const LATER = "2026-11-09T10:00:00.000Z";
const T = "2026-11-09";
const none = new Set<string>();
const b = (key: string, start: number | null, end: number | null, kommentar = "", id?: string): HomeofficeBlock => ({ key, id, start, end, kommentar });

describe("Homeoffice-Anträge (Zeitblöcke)", () => {
  it("starts with the Figma default blocks; Friday only the morning", () => {
    expect(startBlocks("2026-11-11", []).map((x) => [x.start, x.end])).toEqual([
      [480, 750],
      [780, 1020],
    ]);
    expect(startBlocks("2026-11-13", []).map((x) => [x.start, x.end])).toEqual([[480, 750]]);
    expect(sollzeit("2026-11-11")).toBe(510);
    expect(sollzeit("2026-11-13")).toBe(270);
  });

  it("each block becomes its own open request with its comment", () => {
    const list = saveDay([], "2026-11-11", [b("b2", 780, 1020), b("b1", 480, 750, "  Handwerker kommt ")], NOW);
    expect(list.map((x) => [x.start, x.end, x.status, x.kommentar])).toEqual([
      [480, 750, "offen", "Handwerker kommt"],
      [780, 1020, "offen", undefined],
    ]);
    expect(startBlocks("2026-11-11", list).map((x) => x.id)).toEqual(list.map((x) => x.id));
  });

  it("validates missing times, Ende before Beginn and overlaps", () => {
    expect(validate([b("a", 480, null)])).toEqual({ a: "Bitte Endzeit angeben." });
    expect(validate([b("a", 600, 540)])).toEqual({ a: "Startzeit muss kleiner als Endzeit sein." });
    expect(fieldErrors([b("a", 600, 540)])).toEqual({ a: { start: "Startzeit muss kleiner als Endzeit sein.", end: "Endzeit muss größer als Startzeit sein." } });
    // Text that is no time stays in the field and is reported as such, not as "missing".
    expect(fieldErrors([{ ...b("a", null, 600), bad: { start: "25:00" } }])).toEqual({ a: { start: INVALID_TEXT } });
    expect(Object.keys(validate([b("a", 480, 720), b("b", 700, 800)]))).toEqual(["a", "b"]);
    expect(validate([b("a", 480, 720), b("b", 720, 800)])).toEqual({});
    expect(total([b("a", 480, 750), b("b", 780, 1020), b("c", 900, null)])).toBe(510);
  });

  it("Arbeitszeit: more than 6 hours in a row needs a 30-minute break (§ 11 AZG)", () => {
    // 13:00–20:00 = 7 h in one block.
    expect(validate([b("a", 780, 1200)], { pause: true })).toEqual({ a: PAUSE_TEXT });
    // 08:00–12:30 and 13:00–17:00: 30 minutes break, fine.
    expect(validate([b("a", 480, 750), b("b", 780, 1020)], { pause: true })).toEqual({});
    // 08:00–12:00 and 12:15–15:00: a 15-minute gap is no break, 7 h in a row.
    expect(Object.keys(validate([b("a", 480, 720), b("b", 735, 900)], { pause: true }))).toEqual(["a", "b"]);
    // Homeoffice requests are not checked for it.
    expect(validate([b("a", 780, 1200)])).toEqual({});
  });

  it("saving again keeps an unchanged approved block; a changed one is open again", () => {
    let list = saveDay([], "2026-11-11", [b("b1", 480, 750), b("b2", 780, 1020)], NOW);
    list = decide(list, list[0].id, "genehmigt", NOW);
    list = decide(list, list[1].id, "genehmigt", NOW);
    const blocks = startBlocks("2026-11-11", list);
    blocks[1] = { ...blocks[1], end: 960 };
    list = saveDay(list, "2026-11-11", blocks, LATER);
    expect(forDay(list, "2026-11-11").map((x) => [x.start, x.end, x.status])).toEqual([
      [480, 750, "genehmigt"],
      [780, 960, "offen"],
    ]);
  });

  it("a rejected block is replaced when its time is asked for again; deleting frees it", () => {
    let list = saveDay([], "2026-11-12", [b("b1", 480, 750)], NOW);
    list = decide(list, list[0].id, "zurueckgesetzt", NOW);
    // The rejected block is offered again; saved unchanged it is a new open request.
    const again = startBlocks("2026-11-12", list);
    expect(again.map((x) => [x.start, x.end])).toEqual([[480, 750]]);
    expect(saveDay(list, "2026-11-12", again, LATER).map((x) => x.status)).toEqual(["offen"]);
    list = saveDay(list, "2026-11-12", [b("n", 540, 600)], LATER);
    expect(list.map((x) => [x.start, x.status])).toEqual([[540, "offen"]]);
    expect(remove(list, list[0].id)).toEqual([]);
  });

  it("blocks past days, weekends and holidays", () => {
    expect(blockedReason("2026-11-06", T, none)).toMatch(/Vergangene/);
    expect(blockedReason("2026-11-14", T, none)).toMatch(/Wochenende/);
    expect(blockedReason("2026-11-10", T, new Set(["2026-11-10"]))).toMatch(/Feiertag/);
    expect(blockedReason("2026-11-09", T, none)).toBeNull();
  });

  it("reads typed times and adds the next block after the last", () => {
    expect([parseTime("8"), parseTime("830"), parseTime("8.30"), parseTime("17:00"), parseTime("25"), parseTime("")]).toEqual([480, 510, 510, 1020, null, null]);
    expect(nextBlock([b("a", 480, 750)], "n")).toMatchObject({ start: 780, end: 840 });
  });

  it("seeds two open requests for Lucy on the next two working days", () => {
    // Tuesday 10.11.2026 is the demo holiday; Friday is followed by the weekend.
    expect(seedAntraege("2026-11-10").map((x) => [x.day, x.status])).toEqual([
      ["2026-11-11", "offen"],
      ["2026-11-12", "offen"],
    ]);
    expect(seedAntraege("2026-11-12").map((x) => x.day)).toEqual(["2026-11-13", "2026-11-16"]);
  });

  it("seeds two Homeoffice days in the following week (Di beantragt, Do genehmigt)", () => {
    const next = seedNextWeek("2026-12-09");
    expect(next.map((x) => [x.day, x.status])).toEqual([
      ["2026-12-15", "offen"],
      ["2026-12-17", "genehmigt"],
    ]);
  });
});
