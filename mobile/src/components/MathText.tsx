import { memo, useMemo } from "react";
import { View, useWindowDimensions } from "react-native";
import { C } from "@/theme";
import { mathParts } from "../math/notation";
import { T } from "./ui";
import MathDom from "./MathDom";

export default memo(function MathText({ children, size = 17, color = C.ink, passive = false }: {
  children?: string | null;
  size?: number;
  color?: string;
  passive?: boolean;
}) {
  const text = children ?? "";
  const { fontScale } = useWindowDimensions();
  const parts = useMemo(() => mathParts(text), [text]);
  if (!parts.some(p => p.tex)) {
    const prose = parts.map((p, i) => p.break ? "\n\n" :
      p.part && i && !parts[i-1].break ? "\n\n" + p.raw : p.raw).join("");
    return <T size={size} color={color} selectable={!passive}
      style={{ lineHeight: Math.round(size * 1.55), flexShrink: 1 }}>{prose}</T>;
  }
  return (
    <View pointerEvents={passive ? "none" : "auto"} style={{ alignSelf: "stretch", minWidth: 0, flexShrink: 1 }}>
      <MathDom text={text} size={size * fontScale} color={color}
        dom={{ matchContents: true, scrollEnabled: false }} />
    </View>
  );
});
