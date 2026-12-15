// Server-only CLI. Read the candidate on stdin, never via a route or an argument.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { linkSync, lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { parseCatalog } from "../lib/mock-variants";
import { approvedCatalog } from "./mock-catalog-releases";

config({ path: ".env.local", quiet: true });
const dry = process.argv.includes("--check");
const pm = (action: string) => execFileSync("pm2", [action, "planimetrika"], { stdio: "ignore", timeout: 60000 });

async function main() {
  const file = process.env.MOCK_CATALOG_PATH;
  if (!file || !process.env.DATABASE_URL) throw Error("Нет конфигурации каталога или базы");
  if (!dry && file !== "/var/lib/planimetrika/exams/exam-2027-variants.json") throw Error("Проверьте путь каталога");
  if (!lstatSync(file).isFile()) throw Error("Требуется обычный файл каталога");
  const input = readFileSync(0);
  const bytes = process.argv.includes("--base64") ? Buffer.from(input.toString("utf8").trim(), "base64") : input;
  const incoming = approvedCatalog(bytes, true);
  const before = readFileSync(file);
  const old = approvedCatalog(before);
  const catalog = parseCatalog(bytes.toString("utf8"));
  if (incoming.count < old.count) throw Error("Нельзя уменьшить опубликованный каталог");
  const prefix = { ...incoming.data, variants: incoming.data.variants.slice(0, old.count) };
  if (JSON.stringify(old.data) !== JSON.stringify(prefix)) throw Error("Опубликованные варианты изменены");
  if (incoming.count === old.count) { console.log(`EQV2 01–${old.count} уже установлен`); return; }
  const ids = [...catalog.values()].slice(old.count).flatMap(items => items.map(i => i.problemId));
  const client = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query("BEGIN READ ONLY");
    await client.query("SET LOCAL statement_timeout = '20s'");
    const { rows } = await client.query(`
      SELECT EXISTS (SELECT 1 FROM problems WHERE id = ANY($1::text[]))
        OR EXISTS (SELECT 1 FROM mock_attempts m, jsonb_array_elements(m.items) item
          WHERE item->>'problemId' = ANY($1::text[])) AS conflict,
        EXISTS (SELECT 1 FROM mock_attempts m, jsonb_array_elements(m.items) item
          WHERE item->>'problemId' LIKE 'EQV2-06-__') AS draft`, [ids]);
    if (rows[0].conflict) throw Error("Новые идентификаторы уже встречались в БД. Установка остановлена");
    if (old.count === 5 && rows[0].draft) console.log("Найден черновик 06. Для редакции 2 выделены отдельные ID");
    await client.query("COMMIT");
  } finally { await client.end(); }
  if (dry) { console.log(`Проверено ${incoming.count} вариантов, конфликтов нет`); return; }
  pm("describe");
  const suffix = randomUUID();
  const backup = file + ".backup-" + suffix;
  const temp = file + ".tmp-" + suffix;
  writeFileSync(temp, bytes, { flag: "wx", mode: 0o400 });
  try {
    if (!readFileSync(file).equals(before)) throw Error("Исходный каталог изменён");
    linkSync(file, backup);
    renameSync(temp, file);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
  console.log("Резервная копия", backup);
  try {
    execFileSync(process.execPath, ["--import", "tsx", "scripts/check-mock-catalog.ts"], { stdio: "inherit" });
    pm("restart");
    const pid = execFileSync("pm2", ["pid", "planimetrika"], { encoding: "utf8", timeout: 15000 });
    if (!Number(pid.trim())) throw Error("Сайт не запустился");
  } catch {
    renameSync(backup, file);
    pm("restart");
    throw Error("Установка отменена, восстановлен исходный файл");
  }
  console.log(`Установлен EQV2 01–${incoming.count}. Приложение перезапущено`);
}

main().catch(e => {
  console.error(e instanceof Error && /^[А-ЯЁ]/.test(e.message) ? e.message : "Ошибка установки EQV2. Проверьте конфигурацию сервера и состояние PM2");
  process.exitCode = 1;
});
