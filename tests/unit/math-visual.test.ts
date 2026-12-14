import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MathText from "../../components/MathText";
import { mathParts } from "../../mobile/src/math/notation";
import { articlesIn } from "../../lib/seo/articles";
import { reviewed } from "../../mobile/src/math/legacy-identities";
import { diagramSvg } from "../../lib/mobile/diagram-svg";

const html = (text: string) => renderToStaticMarkup(createElement(MathText, { children: text }));

test("legacy expressions have one lossless token stream and render with KaTeX", () => {
  for (const input of [
    "Найдите (2x+5)/(x−1)=8.",
    "x_1^2 + √(4x+1) ≥ 0", "sin²α+cos²α=1", "x∈(−∞; 3]",
    "log₂²x−log₂x=0", "aₙ=2ⁿ", "|2x−3|≤4", "∛27=3", "π/4",
    "Решите систему x−y=8, x+y=10.", "система неравенств x>3, x≤5",
  ]) {
    const parts = mathParts(input);
    assert.equal(parts.map(p => p.raw).join(""),input);
    assert.match(html(input), /class="katex"/, input);
  }
  assert.match(html("2/7"), /class="mfrac"/);
  assert.match(html("система x≥0, y<5."), /class="math-display"/);
  assert.equal(mathParts("x_1^2")[0].tex, "x_{1}^{2}");
  assert.equal(mathParts("логарифм logₐx")[1].tex, "\\operatorname{log}_{a}x");
});

test("explicit inline, display, parts and unsupported prose", () => {
  const input = "а) \\(\\alpha_1\\) б) $x$ в) \\[\\begin{cases}x=1\\\\y<2\\end{cases}\\]";
  assert.equal(mathParts(input).filter(p => p.part).length,3);
  assert.equal(mathParts(input).filter(p => p.tex).length,3);
  assert.equal(mathParts(input).map(p=>p.raw).join(""),input);
  assert.match(html(input),/math-inline/);
  assert.match(html(input),/math-display/);
  for (const raw of ["1 1/2", "a/bc", "a/b/c", "sin x/2", "https://example.org/a/b", "Цена 7,5 руб.", "x^(1+2", "$$x+2"]) {
    assert.deepEqual(mathParts(raw),[{raw}]);
  }
});

test("untrusted and malformed markup cannot create active HTML", () => {
  assert.match(html("<img src=x onerror=alert(1)>"), /&lt;img/);
  for (const input of ["$$\\href{javascript:alert(1)}{link}$$", "$$\\includegraphics{https://example.org}$$", "$\\htmlClass{evil}{x}$"]) {
    assert.doesNotMatch(html(input), /<(a|img|script)\b|class="evil"/i);
  }
  assert.match(html("$$\\frac{x}{$$"), /\\frac/);
});

test("mobile SVG keeps a single coordinate unit and readable marks for a tall plot", () => {
  const svg = diagramSvg({
    kind: "examPlot", range: [-3,4,-10,10],
    curves: [{label:"f", points:[[0,0],[1,1]]}], marks:[[0,0,"P"]],
  });
  assert.ok(svg);
  assert.match(svg,/preserveAspectRatio="xMidYMid meet"/);
  const coords = svg.match(/points="([^"]+)"/)![1].split(/[ ,]/).map(Number);
  assert.equal(coords[2]-coords[0],coords[1]-coords[3]);
  assert.doesNotMatch(svg,/NaN|Infinity|paint-order/);
  assert.match(svg,/>P<\/text>/);
});

test("legacy functions keep the complete argument in the denominator", () => {
  const tokens = mathParts("Найдите (x²−1)/log₂x = (7x−7)/log₂x.");
  assert.equal(tokens.filter(t => t.tex).length, 1);
  assert.equal(tokens[1].block, true);
  assert.equal(tokens[1].tex?.split("{\\operatorname{log}_{2}x}").length, 3);
  assert.equal(mathParts("log₁₅1000/log₂₂₅10⁴")[0].tex,
    "\\dfrac{\\operatorname{log}_{15}1000}{\\operatorname{log}_{225}10^{4}}");
  assert.match(mathParts("18·sin 23°/sin 337°")[0].tex!, /\\dfrac\{\\operatorname\{sin\}23.*\}\{\\operatorname\{sin\}337/);
  assert.match(mathParts("−log₂(log₂(⁴√√2))")[0].tex!, /\\sqrt\[4\]\{\\sqrt\{2\}\}/);
  assert.ok(mathParts("log₂²(4x²)+3log₀,₅(8x)=1")[0].tex?.includes("_{0{,}5}"));
  assert.ok(mathParts("log_{a−6,5}(x²+1)")[0].tex?.includes("_{a-6{,}5}"));
});

test("old decimal powers and successive divisions retain their verified grouping", () => {
  for (const [source, notation] of reviewed) {
    const parts = mathParts(source);
    assert.equal(parts.length, 1, source);
    assert.equal(parts[0].raw, source);
    assert.equal(parts[0].tex, mathParts(notation)[0].tex, source);
    assert.match(html(source), /class="katex"/, source);
  }
  const source = "(p⁴'⁵⁶)³·p²'⁷⁸ : p⁵'³¹ / p¹'¹⁵";
  const [part] = mathParts(source);
  assert.equal(part.raw, source);
  assert.ok(part.tex?.startsWith("\\dfrac{"));
  assert.ok(part.tex?.endsWith("{\\left(p^{5{,}31}\\cdot p^{1{,}15}\\right)}"));
  assert.ok(mathParts("8²'⁸·16²'⁴/32³'²")[0].tex?.includes("8^{2{,}8}"));
  assert.ok(mathParts("log₂₂₅10⁴=log₁₅²10⁴=2log₁₅10")[0].tex?.includes("_{15^{2}}"));
  assert.ok(mathParts("log₁₅²10⁴")[0].tex?.includes("_{15}^{2}"));
  for (const raw of ["A : B / C", "a/bc", "a/b/c", "sin x/2", "x/...", "2026-2029 годов", "сторона треугольника"]) {
    assert.deepEqual(mathParts(raw), [{ raw }]);
  }
});

test("lesson, theory and review examples preserve source and render in full", () => {
  for (const source of [
    "a→(5;−7)", "a→·b→ = x₁x₂+y₁y₂", "x∈(−∞;0)∪{2;4}", "√(p₁·p₂·…·pₖ)",
    "h=(катет₁·катет₂)/гипотенуза", "P=P₁·P(выигрыш|1)+P₂·P(выигрыш|2)",
    "aˣ·aʸ/aᶻ=aˣ⁺ʸ⁻ᶻ", "ⁿ√(a₁ · … · aₙ)", "C(n,k)=n!/(k!(n−k)!)",
    "p₁^a₁", "P=σST⁴", "a∈[−1/3;−1/5)∪{0}", "AB/BC=A₁B₁/B₁C₁",
    "4 cos x − a tg² x = 3 + a", "16/2 + 7/3 + 6/4 = 11 5/6",
  ]) {
    const parts = mathParts(source);
    assert.equal(parts.length, 1, source);
    assert.equal(parts[0].raw, source);
    assert.match(html(source), /class="katex"/, source);
  }
  assert.ok(mathParts("Может ли сумма равняться 16 5/6?")[1].tex?.includes("\\frac{5}{6}"));
  assert.equal(mathParts("сторона BC=6")[0].raw, "сторона ");
  assert.equal(mathParts("В ответ запишите результат пункта в).").some(p => p.part), false);
  assert.equal(mathParts("a→·b→")[0].tex, "\\vec{a}\\cdot \\vec{b}");
  assert.equal(mathParts("p₁^a₁")[0].tex, "p_{1}^{a_{1}}");
});

test("formula cards use valid KaTeX, with stacked base changes and real subscripts", () => {
  for (const article of articlesIn("formuly")) {
    for (const block of article.blocks) {
      if (block.t !== "formulas") continue;
      for (const [label, formula] of block.items) {
        const markup = html(formula);
        assert.match(markup, /class="katex"/, label);
        for (const token of mathParts(formula)) {
          if (token.tex) assert.match(html(token.raw), /class="katex"/, label);
          else assert.doesNotMatch(token.raw, /[=√^_]|log|sin|cos/, label);
        }
        if (label === "Переход к новому основанию") {
          assert.match(markup, /<mfrac>/);
          assert.equal(markup.match(/<msub>/g)?.length, 3);
        }
      }
    }
  }
  assert.match(html("sin∠ABC/sin∠BAC"), /<mfrac>/);
  assert.match(html("n=−4,0,4"), /class="katex"/);
  assert.deepEqual(mathParts("sin x/2"), [{ raw: "sin x/2" }]);
});
