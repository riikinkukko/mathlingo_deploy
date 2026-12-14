import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { newMockItems, publishedMockNumbers } from "../lib/mock-variants";

config({ path: ".env.local" });
const numbers = publishedMockNumbers();
// Keep the installed first edition available during the code rollout and rollback.
const releases = new Map([
  [5, "d89013f7f97d5ebc8c9bf22b846ec8bb12a55d9cbab38923b71c2b18f0368742"],
  [10, "cb4572dc3ec9278bdb67891c2d8d0d08bcc65fc4a072986d3e304e878f33b147"],
]);
if (!releases.has(numbers.length) || numbers.some((n, i) => n !== i + 1)) throw new Error("Неполный каталог EQV2");
const items = numbers.flatMap(n => newMockItems(n, true)!);
const plots = items.filter(i => i.reference?.problem.diagram);
if (plots.length !== numbers.length * 9 / 5 || new Set(items.map(i => i.problemId)).size !== 19 * numbers.length) {
  throw new Error("Некорректный комплект EQV2");
}
// Pin the approved release including its solutions without publishing the private data.
const input = JSON.parse(readFileSync(process.env.MOCK_CATALOG_PATH!, "utf8"));
const digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
if (digest !== releases.get(numbers.length)) {
  throw new Error("Содержимое каталога отличается от проверенной редакции");
}
console.log("EQV2 · проверены варианты", numbers.join(", "), "· заданий", items.length, "· графиков", plots.length);
