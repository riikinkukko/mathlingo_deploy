import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Mascot from "../../components/Mascot";
import { MASCOT_MOODS } from "../../components/geo-art";
import { MASCOT } from "../../mobile/src/assets/svg";

test("Гео: десять разных состояний, одинаковые рисунки на сайте и в приложении", () => {
  const moods = ["idle", "happy", "celebrating", "thinking", "sleepy", "worried", "surprised", "wink", "love", "hint"];
  assert.deepEqual([...MASCOT_MOODS].sort(), moods.sort());
  assert.deepEqual(Object.keys(MASCOT).sort(), moods);
  assert.equal(new Set(Object.values(MASCOT)).size, 10);
  for (const mood of MASCOT_MOODS) {
    const html = renderToStaticMarkup(createElement(Mascot, { mood, float: false }));
    const svg = html.match(/<svg[\s\S]*<\/svg>/)?.[0];
    assert.ok(svg);
    assert.doesNotMatch(html, /<button|geo-float/);
    assert.equal(svg.replace(/\s(?:class|aria-hidden|data-mood)="[^"]*"/g, ""), MASCOT[mood], mood);
  }
});

test("Гео: реплики доступны кнопкой, размер и режим покачивания сохраняются", () => {
  const html = renderToStaticMarkup(createElement(Mascot, { size: 44, interactive: true }));
  assert.match(html, /<button type="button" aria-label="Реплика Гео"/);
  assert.match(html, /width:44px;height:44px/);
  assert.match(html, /geo-float/);
  assert.match(html, /data-mood="idle"/);
});
