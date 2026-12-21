import test from "node:test";
import assert from "node:assert/strict";
import { sortPhotos, mergePlan, cleanPlan, uniqueName, compare, pairKey } from "../site/js/plan.js";

const photo = (id, file, extra) => ({ id, file, folder: "01 January", removed: 0, w: 3000, h: 2000, size: 1, sha: id, dhash: Array(8).fill(id.charCodeAt(0) * 0x1234567 >>> 0), colour: Array(48).fill(id.charCodeAt(0)), ...extra });

test("photos go to their month, the Library or the removed photos", () => {
  const l = sortPhotos([photo("a", "10.jpg"), photo("b", "9.jpg"), photo("c", "x.jpg", { folder: "Library" }), photo("d", "y.jpg", { removed: 5 })]);
  assert.deepEqual(l.months[0].pictures.map(p => p.file), ["9.jpg", "10.jpg"]);
  assert.equal(l.library.pictures[0].rel, "Library/x.jpg");
  assert.equal(l.removed[0].rel, "_removed/01 January/y.jpg");
});
test("a number at the start of the name chooses the frame", () => {
  const l = sortPhotos([photo("a", "beach.jpg"), photo("b", "3 dog.jpg"), photo("c", "1 party.jpg")]);
  assert.deepEqual(mergePlan(l.months, null)[0].map(x => x.file), ["1 party.jpg", "beach.jpg", "3 dog.jpg"]);
});
test("a saved plan survives, without photos that are gone", () => {
  const l = sortPhotos([photo("a", "a.jpg")]);
  const plan = mergePlan(l.months, cleanPlan([[{ file: "a.jpg", focus: "top", rot: 99 }, { file: "gone.jpg" }]]));
  assert.deepEqual(plan[0], [{ file: "a.jpg", focus: "top", rot: 15 }, null, null]);
  assert.deepEqual(cleanPlan("nonsense")[11], [null, null, null]);
});
test("no photo replaces another one with the same name", () => assert.equal(uniqueName(new Set(["a.jpg", "a (2).jpg"]), "a.jpg"), "a (3).jpg"));
test("look-alikes are found once, and stay quiet when both are kept", () => {
  const a = photo("a", "a.jpg"), b = photo("b", "b.jpg", { dhash: a.dhash, colour: a.colour }), c = photo("z", "c.jpg", { dhash: a.dhash.map(v => ~v >>> 0) });
  assert.equal(compare(a, { ...a, id: "q" }), "exact"); assert.equal(compare(a, b), "similar"); assert.equal(compare(a, c), null);
  assert.equal(sortPhotos([a, b, c]).dupPairs.length, 1);
  assert.equal(sortPhotos([a, b, c], [pairKey("b", "a")]).dupPairs.length, 0);
});
