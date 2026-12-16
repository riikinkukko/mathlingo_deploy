/**
 * Генерирует SVG-ресурсы мобильного приложения из веб-иконок и рисунков Гео:
 *   npx tsx --tsconfig tsconfig.tsx-test.json scripts/gen-mobile-assets.ts
 * Результат — mobile/src/assets/svg.ts (не редактировать руками).
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { writeFileSync } from "fs";
import * as Icons from "../components/icons";
import { GEO_VIEW_BOX, MASCOT_MOODS, geoArtwork } from "../components/geo-art";

const icons: Record<string, string> = {};
for (const [name, Comp] of Object.entries(Icons)) {
  if (typeof Comp !== "function" || !name.startsWith("Icon")) continue;
  icons[name.slice(4)] = renderToStaticMarkup(createElement(Comp as any, {})).replace(/\sclass="[^"]*"/g, "");
}

const mascot = Object.fromEntries(MASCOT_MOODS.map((mood) => [
  mood,
  `<svg viewBox="${GEO_VIEW_BOX}">${geoArtwork(mood).replace(/\sclass="[^"]*"/g, "")}</svg>`,
]));

const out = `// Сгенерировано scripts/gen-mobile-assets.ts из components/icons.tsx и
// components/geo-art.ts сайта. Не редактировать руками.
export const ICONS = ${JSON.stringify(icons, null, 2)} as const;

export type IconName = keyof typeof ICONS;

export const MASCOT = ${JSON.stringify(mascot, null, 2)} as const;

export type MascotMood = keyof typeof MASCOT;
`;
writeFileSync("mobile/src/assets/svg.ts", out);
console.log("icons:", Object.keys(icons).length, "moods:", Object.keys(mascot).length);
