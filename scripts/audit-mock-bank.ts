// Запуск: TEST_DATABASE_URL=... npx tsx scripts/audit-mock-bank.ts
import { Client } from "pg";
import {
  buildPools,
  buildVariant,
  MOCK_TASKS,
  MOCK_VARIANT_COUNT,
  mockSlotFor,
  type PoolProblem,
} from "../lib/mock-exam";

interface BankRow extends PoolProblem {
  difficulty: number;
  text: string;
}

async function main() {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString || !/test/i.test(new URL(connectionString).pathname)) {
    throw new Error("Укажите отдельную тестовую базу в TEST_DATABASE_URL");
  }
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN READ ONLY");
    const { rows } = await client.query<BankRow>(`
      SELECT id, ege_task_number AS "egeTaskNumber", skill_id AS "skillId",
             answer_type AS "answerType", correct_answer AS "correctAnswer", difficulty, text
      FROM problems ORDER BY id
    `);
    const pools = buildPools(rows);
    const variants = Array.from({ length: MOCK_VARIANT_COUNT }, (_, i) => buildVariant(pools, i + 1));
    const slots = Array.from({ length: MOCK_TASKS }, (_, i) => {
      const n = i + 1;
      const tagged = rows.filter((row) => row.skillId && row.egeTaskNumber === n);
      const eligible = tagged.filter((row) => mockSlotFor(row) !== null);
      const difficultyCounts: Record<number, number> = {};
      const byText = new Map<string, string[]>();
      for (const row of eligible) {
        difficultyCounts[row.difficulty] = (difficultyCounts[row.difficulty] ?? 0) + 1;
        const text = row.text.trim().replace(/\s+/g, " ");
        const ids = byText.get(text);
        if (ids) ids.push(row.id);
        else byText.set(text, [row.id]);
      }
      const used = new Set(variants.flatMap((variant) => variant.filter((item) => item.n === n).map((item) => item.problemId)));
      return {
        n,
        tagged: tagged.length,
        eligible: eligible.length,
        usedIn20Variants: used.size,
        difficultyCounts,
        duplicateTextIds: [...byText.values()].filter((ids) => ids.length > 1),
      };
    });
    console.log(JSON.stringify({
      total: rows.length,
      withoutSkill: rows.filter((row) => !row.skillId).length,
      withoutNumberWithSkill: rows.filter((row) => row.skillId && row.egeTaskNumber == null).map((row) => row.id),
      eligible: slots.reduce((sum, slot) => sum + slot.eligible, 0),
      variantLengths: [...new Set(variants.map((variant) => variant.length))],
      slots,
    }, null, 2));
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Не удалось проверить банк");
  process.exitCode = 1;
});
