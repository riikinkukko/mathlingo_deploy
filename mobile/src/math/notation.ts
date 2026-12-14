import { reviewed } from "./legacy-identities";

// Conservative scanner shared by Next and Expo. No replacements inside prose.
// Keep raw tokens, including separators, so unsupported notation stays readable.
export type MathPart = { raw: string; tex?: string; block?: boolean; part?: boolean; break?: boolean };
const powers = "⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺⁽⁾ⁿˣⁱʲʸᶻᵏᵗʳᶠᵍᵃᵇᵐᵖ";
const indices = "₀₁₂₃₄₅₆₇₈₉₋₊₍₎ₙₓᵢⱼₐᵦₖₜₘₛₚᵣₕₗₒᵤᵥ";
const highValues = "0123456789-+()nxijyzktrfgabmp";
const lowValues = "0123456789-+()nxijabktmsprhlouv";
const fractions = new Map(Object.entries({
  "½":"12", "⅓":"13", "⅔":"23", "¼":"14", "¾":"34", "⅛":"18", "⅜":"38", "⅝":"58", "⅞":"78",
}));
const names = ["min","max","arcctg","arcsin","arccos","arctg","cos","sin","ctg","tan","log","ln","lg","tg"];
const symbols = new Map(Object.entries({
  "−":"-", "·":"\\cdot ", "×":"\\times ", "÷":"\\div ", "±":"\\pm ", "∓":"\\mp ",
  "≤":"\\le ", "≥":"\\ge ", "≠":"\\ne ", "≈":"\\approx ", "⇒":"\\Rightarrow ",
  "⇔":"\\Leftrightarrow ", "∈":"\\in ", "∪":"\\cup ", "∩":"\\cap ", "⊥":"\\perp ",
  "∞":"\\infty ", "π":"\\pi ", "α":"\\alpha ", "β":"\\beta ", "γ":"\\gamma ",
  "δ":"\\delta ", "θ":"\\theta ", "φ":"\\varphi ", "λ":"\\lambda ", "Δ":"\\Delta ",
  "ω":"\\omega ", "ε":"\\varepsilon ", "μ":"\\mu ", "ρ":"\\rho ", "τ":"\\tau ",
  "ℤ":"\\mathbb{Z}", "ℝ":"\\mathbb{R}", "ℕ":"\\mathbb{N}", "∠":"\\angle ",
  "⩽":"\\le ", "⩾":"\\ge ", "∥":"\\parallel ", "∼":"\\sim ", "△":"\\triangle ",
  "⟹":"\\implies ", "⟺":"\\iff ", "⊂":"\\subset ", "≡":"\\equiv ", "≢":"\\not\\equiv ",
  "⋮":"\\mathrel{\\vdots}", "∨":"\\lor ", "σ":"\\sigma ", "Σ":"\\Sigma ",
  "η":"\\eta ", "κ":"\\kappa ", "ν":"\\nu ", "ξ":"\\xi ", "ψ":"\\psi ", "Ω":"\\Omega ",
  "→":"\\to ", "←":"\\gets ", "…":"\\ldots ", "∗":"\\ast ",
  "<=":"\\le ", ">=":"\\ge ", "!=":"\\ne ", "*":"\\cdot "
}));
const digit = (c: string) => c >= "0" && c <= "9";
const latin = (c: string) => !!c && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z"));
const has = (s: string,c: string) => !!c && s.includes(c);
const ops = "=<>≤≥≠≈⇒⇔∈∪∩⊥+-−·×÷±∓*⩽⩾∥∼⟹⟺⊂≡≢⋮∨→←∗";
function fail(): never { throw new SyntaxError("Unsupported notation"); }

// Word labels occur in old geometry formula cards. Only allow literal,
// reviewed labels as text, never arbitrary TeX or runs of Russian prose.
const labels = new Set([
  "НОД","НОК","угла","сечения","проекции","цил","пр","сеч","разница",
  "И","П","В","З","скорость","время","собств","теч","против",
  "катет","гипотенуза","внешний","внешн","внутр","вписанный","центральный",
  "дуга","хорда","полухорда","радиус","касательная","сторона","периметр",
  "переплата","платёж","выигрыш","брак","путь","осн","полн","бок","шара","конуса",
  "цилиндра","удава","здания","Кати","Насти","вместе","м","К","Вт",
]);
const phrases = [
  "внутр.часть","внутр. часть","цена в начале месяца n","число подходящих машин","общее число машин",
  "число спортсменов из Словении","общее число спортсменов","сумма всех выигрышей",
  "расстояние от точки прямой до плоскости","длина отрезка","произведение трёх рёбер прямого угла",
  "максимальная сумма","фактическая сумма","изменение суммы",
];
const russian = (c: string) => c >= "А" && c <= "я" || c === "ё" || c === "Ё";
function labelAt(s: string, start: number) {
  if (!russian(s[start]) || russian(s[start-1])) return "";
  if (s[start-1] === "_" && s.startsWith("по течению",start)) return "по течению";
  for (const phrase of phrases) if (s.startsWith(phrase,start) && !russian(s[start+phrase.length])) return phrase;
  let j = start+1;
  while (j-start < 16 && russian(s[j])) j++;
  const word = s.slice(start,j);
  if (has("ИПВЗ",word) && s[start-1] !== "_") return "";
  return labels.has(word) && !russian(s[j]) ? word : "";
}

function legacy(source: string, mixed = false) {
  if (source.length > 420) return null;
  // Recognise the standard double-angle identity before a subsequent equality.
  const raw = (reviewed.get(source) ?? source).replace(/^sin2α=2tg α\/(?=\(1\+tg²α\)(?:=|$))/, "sin2α=2tg(α)/");
  let i = 0, meaningful = false;
  const mixedAllowed = mixed || relation(raw);
  // Three or more comma-separated integers denote a list, not a decimal.
  const entries = raw.slice(raw.lastIndexOf("=")+1).split(",");
  const integerList = entries.length >= 3 && entries.every(v => /^[−-]?\d+$/.test(v));
  function space() { while (raw[i] === " ") i++; }
  function script(high: boolean) {
    const chars = high ? powers : indices;
    const values = high ? highValues : lowValues;
    let arg = "", decimal = false;
    while (has(chars,raw[i])) {
      const v = values[chars.indexOf(raw[i++])];
      arg += v;
      if (v === "+" || v === "-") decimal = false;
      if (digit(v) && !decimal && raw[i] === (high ? "'" : ",") &&
          has(chars.slice(0,10),raw[i+1])) {
        i++;
        decimal = true;
        arg += "{,}";
      }
    }
    return arg;
  }
  function atom(depth: number, withScripts = true): string {
    if (depth > 24) fail();
    space();
    const c = raw[i];
    let out = "";
    const label = labelAt(raw,i);
    if (label) {
      out = "\\text{" + label + "}";
      i += label.length;
    } else if (raw.startsWith("...",i)) {
      i += 3;
      out = "\\ldots ";
      meaningful = true;
    } else if (has("([|{",c)) {
      i++;
      const inside = expr(depth+1,c);
      const end = raw[i++];
      if (c === "|" ? end !== "|" : c === "{" ? end !== "}" : !has(")]",end)) fail();
      if (c !== "|" && !inside.includes(";") && (c === "(") !== (end === ")")) fail();
      out = c === "{" ? "\\left\\{" + inside + "\\right\\}" : "\\left" + c + inside + "\\right" + end;
      meaningful = true;
    } else if (has("√∛∜",c) || has(powers,c)) {
      let index = c === "∛" ? "3" : c === "∜" ? "4" : "";
      if (has(powers,c)) {
        index = script(true);
        if (raw[i] !== "√") fail();
      }
      i++;
      out = "\\sqrt" + (index ? "["+index+"]" : "") + "{" + atom(depth+1) + "}";
      meaningful = true;
    } else if (fractions.has(c)) {
      const [a,b] = fractions.get(c)!;
      out = "\\frac{" + a + "}{" + b + "}";
      i++;
      meaningful = true;
    } else if (digit(c)) {
      const start = i++;
      while (digit(raw[i])) i++;
      out = raw.slice(start,i);
      if (has(".,",raw[i]) && digit(raw[i+1]) && !(raw[i] === "," && integerList)) {
        out += raw[i++] === "," ? "{,}" : ".";
        while (digit(raw[i])) out += raw[i++];
      }
      // Mixed fraction written with dedicated numerator and denominator glyphs.
      while (raw[i] === " " && digit(raw[i+1])) {
        const begin = ++i;
        while (digit(raw[i])) i++;
        const group = raw.slice(begin,i);
        if (group.length === 3 && out.length <= 3 && !out.includes(".")) {
          out += "\\," + group;
          meaningful = true;
        } else {
          if (!mixedAllowed || raw[i++] !== "/" || group.length > 2) fail();
          const den = i;
          while (digit(raw[i])) i++;
          const bottom = raw.slice(den,i);
          if (!(+group > 0 && +group < +bottom)) fail();
          meaningful = true;
          return out + "\\frac{" + group + "}{" + bottom + "}";
        }
      }
      const saved = i, num = script(true);
      if (num && raw[i] === "⁄" && has(indices,raw[i+1])) {
        i++;
        out += "\\frac{" + num + "}{" + script(false) + "}";
        meaningful = true;
      } else i = saved;
    } else if (latin(c)) {
      const fn = names.find(name => raw.startsWith(name,i));
      if (fn) {
        i += fn.length;
        out = "\\operatorname{" + fn + "}";
        meaningful = true;
      } else {
        const start = i++;
        if (c <= "Z") while (latin(raw[i]) && raw[i] <= "Z") i++;
        else if (latin(raw[i]) && latin(raw[i+1]) && !names.some(n=>raw.startsWith(n,i)) &&
          !["abc","hab","aku","xyz","bcd","acd","abd","aba"].includes(raw.slice(start,start+3))) fail();
        out = raw.slice(start,i);
        if (c <= "Z" && raw.startsWith("max",i) && !latin(raw[i+3])) {
          out += "_{\\mathrm{max}}";
          meaningful = true;
          i += 3;
        }
        // Only a trailing arrow denotes a vector. An arrow between
        // expressions remains a relation, including in derivations.
        if (raw[i] === "→" && (!raw[i+1] || has("(·+−-)=|",raw[i+1]) ||
          (raw[i+1] === " " && has("=·+−-",raw[i+2]))) && has("abcr",c) && i === start+1) {
          out = "\\vec{" + out + "}";
          meaningful = true;
          i++;
        }
      }
    } else if (symbols.has(c) && !has(ops,c)) {
      out = symbols.get(c)!;
      i++;
      meaningful = true;
    } else fail();
    let up = false, down = false;
    while (withScripts && i < raw.length) {
      const t = raw[i];
      if (digit(raw[i-1]) && raw.startsWith(" °C",i)) {
        out += "\\,^{\\circ}\\mathrm{C}";
        i += 3;
        meaningful = true;
      } else if (t === "%" && digit(raw[i-1])) {
        out += "\\%";
        i++;
      } else if (t === "!" && raw[i+1] !== "=") {
        i++;
        out += "!";
        meaningful = true;
      } else if (t === "°" || t === "′" || t === "'") {
        out += t === "°" ? "^{\\circ}" : "'";
        meaningful = true;
        i++;
      } else if (has(powers,t) || has(indices,t) || t === "^" || t === "_") {
        const high = t === "^" || has(powers,t);
        if (high ? up : down) fail();
        if (high) up = true;
        else down = true;
        let arg = "";
        if (t === "^" || t === "_") {
          i++;
          if (raw[i] === "{") {
            i++;
            arg = expr(depth+1, "{");
            if (raw[i++] !== "}") fail();
          } else {
            const sign = has("-−",raw[i]) ? (i++, "-") : "";
            arg = sign + atom(depth+1,false);
            if (high && down && has(indices,raw[i])) arg += "_{" + script(false) + "}";
          }
        } else arg = script(high);
        out += (high ? "^{" : "_{") + arg + "}";
        meaningful = true;
      } else break;
    }
    return out;
  }

  function product(depth: number, closing: string): string {
    let numerator = "", denominator = "", divided = false, bareFunction = false;
    while (i < raw.length) {
      const last = raw[i-1];
      space();
      const c = raw[i];
      if (digit(last) && digit(c)) fail();
      if (!c || has(ops + "]} );!,",c) || (c === "|" && closing === "|")) break;
      if (c === "|" && numerator && ((closing === "(" && raw[raw.lastIndexOf("(",i)-1] === "P") ||
          (!closing && raw.indexOf("|") === raw.lastIndexOf("|") && raw[i-1] === " " && raw[i+1] === " "))) break;
      if (c === "/") {
        if (divided || !numerator || bareFunction) fail();
        divided = meaningful = true;
        i++;
        space();
        if (has("-−",raw[i])) {
          i++;
          denominator = "-" + atom(depth+1);
        }
        continue;
      }
      const start = i;
      let part = atom(depth);
      if (part.startsWith("\\operatorname")) {
        const spaced = raw[i] === " ";
        space();
        const first = raw[i];
        if (!first || has(ops + ")]};!,/",first)) {
          if (!first || !has("=<>≈≤≥",first)) fail();
          if (divided) {
            if (denominator) fail();
            denominator = part;
          } else numerator += part;
          break;
        }
        if (digit(first)) {
          part += atom(depth+1);
          // sin 2α, cos 3x, etc.
          if (has("αβγθφπx",raw[i])) part += atom(depth+1);
        } else {
          if (first === "∠") part += atom(depth+1);
          part += atom(depth+1);
        }
        // "sin x/2" can also mean sin(x/2). A degree sign or
        // parentheses delimit the argument, as does a numeric log base
        // with a numeric argument in the legacy bank.
        if (first !== "∠" && first !== "(" && raw[i-1] !== "°" && !raw.startsWith("minX(",start) &&
            !(raw.startsWith("log",start) && digit(first) && !spaced)) bareFunction = true;
      }
      if ((has("CSV",part) || part === "\\operatorname{min}X") && raw[i] === "(") {
        const args = atom(depth+1);
        part += args;
      }
      if (divided) {
        // Indexed segments such as A₁B₁ are one geometric label.
        // Leave ambiguous a/bc and chains a/b/c untouched.
        if (denominator && denominator !== "S\\triangle " && !(c === "△" && denominator === "S") && !(c >= "A" && c <= "Z" && (has(indices,last) ||
          (digit(last) && denominator[0] >= "A" && denominator[0] <= "Z"))) &&
          !(digit(c) && last >= "A" && last <= "Z")) fail();
        denominator += part;
      } else numerator += part;
    }
    if (!numerator || (divided && !denominator)) fail();
    return divided ? "\\dfrac{" + numerator + "}{" + denominator + "}" : numerator;
  }

  function expr(depth: number, closing: string): string {
    let out = "";
    space();
    if (has("=≠≤≥⩽⩾≈<>⇒⇔⟹⟺→←",raw[i]) && !symbols.has(raw.slice(i,i+2))) {
      const leading = raw[i++];
      out = symbols.get(leading) ?? leading;
      meaningful = true;
    }
    while (i < raw.length) {
      space();
      if (has("-−+±∓",raw[i])) {
        meaningful = true;
        const sign = raw[i++];
        out += symbols.get(sign) ?? sign;
      }
      out += product(depth,closing);
      space();
      if (!raw[i] || has(")]}",raw[i]) || (closing === "|" && raw[i] === "|")) break;
      const pair = raw.slice(i,i+2);
      const op = symbols.has(pair) ? pair : raw[i];
      if (!has(ops,op[0]) && !(has(";,",op) && closing) && !(op === "," && integerList) && op !== "|" && op !== "!=") fail();
      i += op.length;
      out += op === "|" ? "\\mid " : symbols.get(op) ?? op;
      meaningful = true;
      if (i === raw.length) fail();
    }
    return out;
  }

  if (raw.includes("//") || raw.includes("/...")) return null;
  try {
    const tex = expr(0,"");
    return i === raw.length && meaningful && tex ? tex : null;
  } catch { return null; }
}

const delimiters = [["$$","$$",true],["\\[","\\]",true],["\\(","\\)",false],["$","$",false]] as const;
const formulaChar = (c: string) => fractions.has(c) || digit(c) || latin(c) || symbols.has(c) ||
  has(ops + powers + indices + "()[]{}_^/|√∛∜°′'!⁄",c);
const system = ["система","систему","система уравнений","систему уравнений","система неравенств","систему неравенств"];
const relation = (s: string) => [...s].some(c => has("=<>≤≥⩽⩾",c));

export function mathParts(input: string): MathPart[] {
  const parts: MathPart[] = [];
  let plain = "", i = 0, paragraph = 0;
  function flush() {
    if (plain) parts.push({ raw: plain });
    plain = "";
  }
  while (i < input.length) {
    const start = i, c = input[i];
    const delim = delimiters.find(d => input.startsWith(d[0],i));
    if (delim) {
      const [left,right,block] = delim;
      const end = input.indexOf(right,i+left.length);
      if (end < 0) { plain += input.slice(i); break; }
      i = end+right.length;
      const tex = input.slice(start+left.length,end);
      if (tex.trim() && tex.length <= 1200) {
        flush();
        parts.push({raw:input.slice(start,i),tex,block});
      } else plain += input.slice(start,i);
      continue;
    }
    if (has("абв",c) && input[i+1] === ")" && !has(".,;:!?",input[i+2]) && (i === 0 || has(" \n\t",input[i-1]))) {
      flush();
      parts.push({raw:c+")", part:true});
      paragraph = i += 2;
      continue;
    }
    if (c === "\n" || (c === " " && i-paragraph > 145 && has(".?!",input[i-1]) &&
        input[i+1] >= "А" && input[i+1] <= "Я" && input[i-3] >= "а" && input[i-3] <= "я")) {
      flush();
      parts.push({raw:c,break:true});
      paragraph = ++i;
      continue;
    }
    if (input.startsWith("https://",i) || input.startsWith("http://",i)) {
      while (i<input.length && !has(" \n\t", input[i])) plain += input[i++];
      continue;
    }
    if (c === "·" && input[i-2] === ")" && russian(input[i-3])) { plain += c; i++; continue; }
    if (!formulaChar(c)) {
      const label = labelAt(input,i);
      if (!label || (input[i+label.length] === " " && !has("=<>≈≤≥",input[i+label.length+1]))) {
        plain+=c;
        i++;
        continue;
      }
    }
    let depth = 0, groupStart = -1;
    while (i<input.length) {
      const ch=input[i];
      if (russian(ch)) {
        const word = labelAt(input,i);
        if (!word) break;
        i += word.length;
        continue;
      }
      if (input.startsWith("...",i) && (depth || has("+−·×=",input[i-1]) ||
          (input[i-1] === " " && has("+−·×=",input[i-2])))) { i += 3; continue; }
      if (has("([{",ch)) {
        if (!depth) groupStart = i;
        depth++;
      }
      if (has(")]}",ch)) {
        if (!depth) break;
        depth--;
      }
      if (ch === " " && input[i+1] === "(" && !depth && !names.some(n => input.endsWith(n,i)) &&
          !has(ops + "/^_",input[i-1])) break;
      // A new assignment following a value without punctuation starts
      // its own formula ("a = 1/3 y₀ = 1"), not an implicit denominator.
      if (ch === " " && !depth && latin(input[i+1]) && !has(ops+powers,input[i-1]) &&
          !names.some(n=>input.endsWith(n,i)) && i-start < 420 && input.slice(start,i).includes("/")) {
        let j = i+2;
        while (has(indices,input[j])) j++;
        if (input[j] === " ") j++;
        if (has("=<>≤≥",input[j])) break;
      }
      if (ch === " " && input[i+1] === "-" && !formulaChar(input[i+2]) && input[i+2] !== " ") break;
      if (ch === " " && input.startsWith("...",i+1) && has("+−·×=",input[i-1])) { i++; continue; }
      if (ch === " " && has("=+-−·/",input[i-1]) && labelAt(input,i+1)) { i++; continue; }
      if (has("⇒⇔⟹⟺→=<>≥≤·",ch) && i > start && input[i-1] === " " &&
          (russian(input[i+1]) || (input[i+1] === " " && russian(input[i+2]) && !labelAt(input,i+2)))) {
        i--;
        break;
      }
      if (ch === "/" && input.startsWith("...",i+1)) { i += 4; break; }
      if (ch === "-" && russian(input[i+1])) break;
      if (ch === " " && input.startsWith("°C",i+1) && digit(input[i-1])) { i+=3; continue; }
      if (ch === "%" && digit(input[i-1])) { i++; continue; }
      if (formulaChar(ch) || (depth && has(";,",ch)) ||
          (ch === "," && has(indices,input[i-1]) && has(indices,input[i+1])) ||
          (has(".,",ch) && digit(input[i-1]) && digit(input[i+1])) ||
          (ch === " " && formulaChar(input[i+1]))) i++;
      else break;
    }
    // An opening parenthesis can introduce prose, e.g. "AD² (квадрат ...)".
    // Keep malformed mathematical groups intact (x^(1+2 must not become x).
    if (depth && groupStart > start && i-start < 420 && input[groupStart-1] === " ") {
      i = groupStart-1;
      if (i-start >= 2 && has("⇒⇔⟹⟺→",input[i-1]) && input[i-2] === " ") i -= 2;
    }
    else if (depth && groupStart === start && i-start < 420 && (russian(input[i]) ||
      (has(" \n\t",input[i]) && (russian(input[i+1]) || has("—⇒⇔⟹⟺→",input[i+1]))))) {
      plain += input[start];
      i = start+1;
      continue;
    }
    if (i === start) { plain+=input[i++]; continue; }
    let raw = input.slice(start,i);
    // A colon followed by a slash can denote successive divisions.
    // Avoid turning the right-hand side alone into a new denominator.
    if (input.startsWith(" : ",i)) {
      let end = i+3;
      while (formulaChar(input[end]) || (input[end] === " " && formulaChar(input[end+1]))) end++;
      const chain = input.slice(start,end);
      if (chain.includes("/") && reviewed.has(chain)) { raw = chain; i = end; }
      else if (input.slice(i+3,end).includes("/") && !relation(chain) && (latin(c) || digit(c) || c === "(")) {
        plain += chain;
        i = end;
        continue;
      }
    }
    if (raw.length === 9 && raw[4] === "-" && [...(raw.slice(0,4)+raw.slice(5))].every(digit) && input.startsWith(" год",i)) {
      plain += raw;
      continue;
    }
    let tex = legacy(raw, start >= 2 && input[start-1] === " " && (russian(input[start-2]) || has(":)",input[start-2])));
    if (!tex) { plain += raw; continue; }

    const intro = plain.trimEnd().toLowerCase();
    if (system.some(label => intro.endsWith(label)) && relation(raw) && input.startsWith(", ",i)) {
      let j=i+2;
      while (formulaChar(input[j]) || (input[j] === " " && formulaChar(input[j+1]))) j++;
      const row = input.slice(i+2,j);
      const second = legacy(row);
      if (second && relation(row)) {
        tex = "\\begin{cases}" + tex + "\\\\" + second + "\\end{cases}";
        raw = input.slice(start,j);
        i = j;
      }
    }
    flush();
    parts.push({raw,tex,block:tex.includes("\\begin{cases}") || raw.length >= 30 ||
      (tex.includes("\\dfrac") && raw.length >= 15)});
  }
  flush();
  // Keep the terminating punctuation on the formula line.
  for (let k=1; k<parts.length; k++) {
    const prev = parts[k-1], next = parts[k];
    if (prev.tex && !next.tex && has(".,;:!?",next.raw[0])) {
      prev.raw += next.raw[0];
      prev.tex += "\\text{" + next.raw[0] + "}";
      next.raw = next.raw.slice(1);
    }
  }
  return parts;
}
