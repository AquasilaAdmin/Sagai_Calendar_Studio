import test from "node:test";
import assert from "node:assert/strict";
import * as H from "../site/js/holidays.js";
import { config } from "./setup.js";
const AU = config("australia"), GENERAL = config("general"), OFFICIAL = config("official-australia");

test("Easter Sunday", () => {
  for (const [y, d] of [[2024, "2024-03-31"], [2025, "2025-04-20"], [2026, "2026-04-05"], [2027, "2027-03-28"], [2028, "2028-04-16"], [2038, "2038-04-25"]]) assert.equal(H.easter(y), d);
});
for (const region of Object.keys(AU.regions)) test(`2027 in ${region} matches the official list`, () => {
  const d = H.build(AU, 2027, region, OFFICIAL), list = OFFICIAL["2027"].regions[region].days;
  assert.deepEqual(d.extras, [], "official dates that are not calculated");
  // Dates we add on purpose: one not set yet, and the real day of a holiday that moves to a weekday
  const others = d.rows.filter(r => !list[r.date]);
  assert.ok(others.every(r => r.tentative || r.note.startsWith("public holiday on")), JSON.stringify(others));
  assert.equal(new Set(d.rows.map(r => r.key)).size, d.rows.length);
});
test("the Anzac Day rules differ by state", () => {
  const days = (y, s) => H.build(AU, y, s).rows.filter(r => r.id === "anzac").map(r => `${r.date.slice(5)} ${r.type}`);
  assert.deepEqual(days(2027, "NSW"), ["04-25 holiday", "04-26 holiday"]);
  assert.deepEqual(days(2032, "NSW"), ["04-25 holiday"], "the NSW extra day was declared for 2026 and 2027 only");
  assert.deepEqual(days(2027, "VIC"), ["04-25 holiday"]);
  assert.deepEqual(days(2027, "QLD"), ["04-25 partial", "04-26 holiday"]);
});
test("Christmas on a Sunday moves the extra day past Boxing Day", () => {
  const d = H.build(AU, 2033, "NSW").rows.filter(r => r.date >= "2033-12-25").map(r => r.date);
  assert.deepEqual(d, ["2033-12-25", "2033-12-26", "2033-12-27"]);
});
test("another year has no official list and says so", () => {
  const d = H.build(AU, 2029, "NSW", OFFICIAL);
  assert.equal(d.source.ok, false); assert.ok(d.rows.every(r => r.status === "calc-only"));
});
test("the general calendar starts with every date switched off", () => {
  const d = H.build(GENERAL, 2027, null);
  assert.ok(d.rows.length > 5 && d.rows.every(r => !r.include && r.type === "family"));
});
