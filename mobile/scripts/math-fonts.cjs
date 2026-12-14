// Metro copies the DOM stylesheet but not its relative font URLs into www.bundle.
// Embed only KaTeX's local WOFF2 fonts so the same DOM component works offline.
const fs = require("node:fs");
const path = require("node:path");
const dist = path.dirname(require.resolve("katex"));
const css = fs.readFileSync(path.join(dist, "katex.min.css"), "utf8");
let count = 0;
const bundled = css.replace(/src:url\(fonts\/(KaTeX_[\w-]+\.woff2)\)[^}]+/g, (_, file) => {
  const data = fs.readFileSync(path.join(dist, "fonts", file)).toString("base64");
  count++;
  return 'src:url("data:font/woff2;base64,' + data + '") format("woff2")';
});
if (!count || bundled.includes("url(fonts/")) throw Error("Unexpected KaTeX font layout");
fs.writeFileSync(path.join(__dirname, "../src/math/katex.generated.css"), bundled);
