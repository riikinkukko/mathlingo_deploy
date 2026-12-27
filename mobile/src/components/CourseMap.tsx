import type { ExamMapRow } from "@/lib/types";
import { View } from "react-native";
import { Card, Pill, T } from "./ui";
import { C } from "@/theme";

export function CourseMap({ rows }: { rows?: ExamMapRow[] }) {
  if (!rows?.length) return null;
  return (
    <Card style={{ gap: 8 }}>
      <T w="bold">Карта экзамена</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {rows.map((r) => (
          <Pill
            key={r.n}
            text={`№${r.n} · ${r.total ? r.solved + "/" + r.total : "—"}`}
            bg={r.status === "mastered" ? C.pineLight : C.white}
            color={C.inkSoft}
          />
        ))}
      </View>
      {rows.some((r) => r.status === "intro") && (
        <T size={12} color={C.inkSoft}>По №16–19 пока есть только стартовые задачи. Их решений недостаточно для оценки освоения.</T>
      )}
    </Card>
  );
}
