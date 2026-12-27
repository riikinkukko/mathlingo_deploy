import { View } from "react-native";
import { Card, Pill, T } from "./ui";
import { C } from "@/theme";

export function CourseMap({ rows }: { rows?: { n: number; total: number; solved: number; models: number }[] }) {
  if (!rows?.length) return null;
  return (
    <Card style={{ gap: 8 }}>
      <T w="bold">Карта экзамена</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {rows.map((r) => (
          <Pill
            key={r.n}
            text={`№${r.n} · ${r.total ? r.solved + "/" + r.total : "—"}`}
            bg={r.models >= 2 && r.solved >= Math.min(5, r.total) ? C.pineLight : C.white}
            color={C.inkSoft}
          />
        ))}
      </View>
    </Card>
  );
}
