import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { newMockItems, publishedMockNumbers } from "../lib/mock-variants";
import { approvedCatalog } from "./mock-catalog-releases";

config({ path: ".env.local" });
const numbers = publishedMockNumbers();
const release = approvedCatalog(readFileSync(process.env.MOCK_CATALOG_PATH!));
if (release.count !== numbers.length || numbers.some((n, i) => n !== i + 1)) throw new Error("Неполный каталог EQV2");
const items = numbers.flatMap(n => newMockItems(n, true)!);
const plots = items.filter(i => i.reference?.problem.diagram);
const detailed = items.filter(i => i.reference?.problem.answerType === "DETAILED");
if (plots.length !== release.plots || detailed.length !== 7 * numbers.length
  || new Set(items.map(i => i.problemId)).size !== 19 * numbers.length) {
  throw new Error("Некорректный комплект EQV2");
}
console.log("EQV2 · проверены варианты", numbers.join(", "), "· заданий", items.length,
  "· развёрнутых решений", detailed.length, "· графиков", plots.length);
