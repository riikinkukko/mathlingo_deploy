import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { newMockItems, publishedMockNumbers } from "../lib/mock-variants";

config({ path: ".env.local" });
const numbers = publishedMockNumbers();
if (![1, 2, 3, 4, 5].every(n => numbers.includes(n))) throw new Error("Нет обязательных редакций EQV2 01–05");
const plots = numbers.slice(0, 5).flatMap(n => newMockItems(n, true)!).filter(i => i.reference?.problem.diagram);
if (plots.length !== 9) throw new Error("Неполный комплект графиков EQV2");
// Pin the approved release including its solutions without publishing the private data.
const input = JSON.parse(readFileSync(process.env.MOCK_CATALOG_PATH!, "utf8"));
const digest = createHash("sha256").update(JSON.stringify(input)).digest("hex");
if (digest !== "d89013f7f97d5ebc8c9bf22b846ec8bb12a55d9cbab38923b71c2b18f0368742") {
  throw new Error("Содержимое каталога отличается от проверенной редакции");
}
console.log("EQV2 · проверены варианты", numbers.join(", "));
