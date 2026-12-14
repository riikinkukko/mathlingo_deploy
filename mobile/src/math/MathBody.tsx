import React from "react";
import katex from "katex";
import { mathParts, type MathPart } from "./notation";

function renderFormula({ tex, block }: MathPart) {
  if (!tex) return null;
  try {
    // No persistent macros, HTML extensions, network resources or user-supplied HTML.
    return katex.renderToString(tex, {
      trust: false, throwOnError: true, strict: "error", maxExpand: 250,
      maxSize: 12, displayMode: Boolean(block), output: "htmlAndMathml",
    });
  } catch {
    return null;
  }
}

/** Shared by Next.js and the local Expo DOM component. */
export default function MathBody({ children, className = "" }: {
  children?: string | null;
  className?: string;
}) {
  const parts = mathParts(children ?? "");
  return (
    <span className={"math-text " + className}>
      {parts.map((p, index) => {
        if (p.break) return <span key={index} className="math-break" />;
        if (p.part) return (
          <React.Fragment key={index}>
            {index > 0 && !parts[index-1].break && <span className="math-break" />}
            <strong className="math-letter">{p.raw}</strong>
          </React.Fragment>
        );
        const html = renderFormula(p);
        if (!html) return p.raw;
        return (
          <span key={index} className={p.block ? "math-display" : "math-inline"}
            dangerouslySetInnerHTML={{ __html: html }} />
        );
      })}
    </span>
  );
}
