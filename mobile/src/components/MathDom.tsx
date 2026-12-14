"use dom";

import type { DOMProps } from "expo/dom";
import "../math/katex.generated.css";
import "../math/math.css";
import MathBody from "../math/MathBody";

export default function MathDom({ text, size, color }: {
  text: string;
  size: number;
  color: string;
  dom?: DOMProps;
}) {
  return (
    <div style={{ color, minWidth: 0, width: "100%", fontSize: size, fontFamily: "Nunito_400Regular, Nunito, system-ui, sans-serif" }}>
      <style>{`body:has(.native-math) { margin: 0; background: transparent }
        .native-math { font-size: inherit; }`}</style>
      <MathBody className="native-math">{text}</MathBody>
    </div>
  );
}
