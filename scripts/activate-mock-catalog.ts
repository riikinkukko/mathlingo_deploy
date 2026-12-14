// Server-only CLI. Read the candidate on stdin, never via a route or an argument.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { linkSync, lstatSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { config } from "dotenv";
import { Client } from "pg";
import { parseCatalog } from "../lib/mock-variants";

config({ path: ".env.local", quiet: true });
const hash = (data: Buffer) => createHash("sha256").update(data).digest("hex");
const incoming = "5cbe5b9fa8690f5e7aa2403ddb5a92bd58124ff47a7c6423e3c43420a0ec99b5";
const dry = process.argv.includes("--check");
const pm = (action: string) => execFileSync("pm2", [action, "planimetrika"], { stdio: "ignore", timeout: 60000 });

async function main() {
  const file = process.env.MOCK_CATALOG_PATH;
  if (!file || !process.env.DATABASE_URL) throw Error("Нет конфигурации каталога или базы");
  if (!dry && file !== "/var/lib/planimetrika/exams/exam-2027-variants.json") throw Error("Проверьте путь каталога");
  if (!lstatSync(file).isFile()) throw Error("Требуется обычный файл каталога");
  const input = readFileSync(0);
  const bytes = process.argv.includes("--base64") ? Buffer.from(input.toString("utf8").trim(), "base64") : input;
  if (hash(bytes) !== incoming) throw Error("Контрольная сумма SHA-256 нового файла не совпала");
  const before = readFileSync(file);
  if (hash(before) === incoming) { console.log("EQV2 01–10 уже установлен"); return; }
  const old = JSON.parse(before.toString("utf8"));
  const catalog = parseCatalog(bytes.toString("utf8"));
  const prefix = JSON.parse(bytes.toString("utf8"));
  prefix.variants = prefix.variants.slice(0, 5);
  if (JSON.stringify(old) !== JSON.stringify(prefix)) throw Error("Варианты 01–05 отличаются от опубликованных");
  const ids = [...catalog.values()].slice(5).flatMap(items => items.map(i => i.problemId));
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
    if (rows[0].draft) console.log("Найден черновик 06. Для редакции 2 выделены отдельные ID");
    await client.query("COMMIT");
  } finally { await client.end(); }
  if (dry) { console.log("Проверено 10 вариантов, конфликтов нет"); return; }
  pm("describe");
  const suffix = randomUUID();
  const backup = file + ".backup-" + suffix;
  const temp = file + ".tmp-" + suffix;
  writeFileSync(temp, bytes, { flag: "wx", mode: 0o400 });
  try {
    if (hash(readFileSync(file)) !== hash(before)) throw Error("Исходный каталог изменён");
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
  console.log("Установлен EQV2 01–10. Приложение перезапущено");
}

main().catch(e => {
  console.error(e instanceof Error && /^[А-ЯЁ]/.test(e.message) ? e.message : "Ошибка установки EQV2. Проверьте конфигурацию сервера и состояние PM2");
  process.exitCode = 1;
});
