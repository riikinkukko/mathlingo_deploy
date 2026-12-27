import { useState } from "react";
import { Pressable, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorText } from "@/lib/api";
import type { ExamMapRow, MobileProblem } from "@/lib/types";
import { Button, Card, Empty, ErrorBox, Header, Loading, Pill, Row, Screen, T } from "@/components/ui";
import ProblemCard from "@/components/ProblemCard";
import { plural } from "@/lib/hooks";
import { C, R } from "@/theme";

interface MapPayload {
  total: number;
  rows: ExamMapRow[];
}
interface SetPayload {
  n: number;
  total: number;
  solved: number;
  locked: number;
  items: { problem: MobileProblem; skillTitle: string }[];
}

/**
 * Тренировка по номерам ЕГЭ: карта из 19 номеров → подборка задач номера
 * (сначала не решённые). Сервер: app/api/m/practice, lib/practice.ts.
 */
export default function PracticeScreen() {
  const [n, setN] = useState<number | null>(null);
  return n == null ? <MapView onPick={setN} /> : <SetView n={n} onBack={() => setN(null)} />;
}

function MapView({ onPick }: { onPick: (n: number) => void }) {
  const q = useQuery({ queryKey: ["practice-map"], queryFn: () => api<MapPayload>("/api/m/practice") });
  const header = <Header title="Тренировка по номерам" subtitle="Задания ЕГЭ от №1 до №19" />;
  if (q.isLoading && !q.data) return <Loading />;
  if (!q.data) return <Screen header={header}><ErrorBox message={errorText(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const byN = new Map(q.data.rows.map((r) => [r.n, r]));
  const mastered = q.data.rows.filter((r) => r.status === "mastered").length;
  return (
    <Screen header={header} onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <T color={C.inkSoft}>
        По №16–19 пока есть только стартовые задачи. Их решений недостаточно для оценки освоения. Во второй части учитываются решения, зачтённые проверяющим. Освоено {mastered} из {q.data.total}.
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {Array.from({ length: q.data.total }, (_, i) => i + 1).map((k) => {
          const r = byN.get(k);
          const done = r && r.status === "mastered";
          const started = r && r.solved > 0;
          return (
            <Pressable
              key={k}
              disabled={!r?.total}
              onPress={() => onPick(k)}
              accessibilityLabel={`Задание ${k}. Решено ${r?.solved ?? 0} из ${r?.total ?? 0}${r?.status === "intro" ? ". Стартовый набор решён" : ""}`}
              style={({ pressed }) => ({
                width: "18%",
                aspectRatio: 1,
                borderRadius: R.input,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: !r ? C.white : done ? C.pineDark : started ? C.pineMint : C.grid,
                borderWidth: r ? 0 : 1.5,
                borderColor: C.line,
                borderStyle: r ? "solid" : "dashed",
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <T w="black" size={18} color={done ? C.white : r ? C.ink : C.inkSoft}>
                {k}
              </T>
              {r ? (
                <T size={10} color={done ? "rgba(255,255,255,0.8)" : C.inkSoft}>
                  {r.solved}/{r.total}
                </T>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

function SetView({ n, onBack }: { n: number; onBack: () => void }) {
  const qc = useQueryClient();
  const [training,setTraining] = useState(false);
  const q = useQuery({ queryKey: ["practice", n, training], queryFn: () => api<SetPayload>(`/api/m/practice?n=${n}&mode=${training ? "training" : "exam"}`), staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [index, setIndex] = useState(0);
  const [solvedNow, setSolvedNow] = useState(false);
  const header = <Header title={`Задание №${n}`} onBack={onBack} />;
  if (q.isLoading && !q.data) return <Loading />;
  if (!q.data) return <Screen header={header}><ErrorBox message={errorText(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const { items } = q.data;
  const item = items[index];
  const toggle = <Button kind="secondary" title={training ? "К экзаменационным заданиям" : "К учебным упражнениям"} onPress={() => {
    setIndex(0);
    setSolvedNow(false);
    setTraining(!training);
  }} />;

  if (!items.length) {
    const text =
      q.data.total === 0
        ? "Пока нет задач в этом режиме."
        : q.data.locked > 0
          ? "Задачи этого номера пока закрыты на твоём тарифе."
          : "Задач для тренировки пока нет.";
    return (
      <Screen header={header}>
        {toggle}
        <Empty mood="thinking" title={`Задание №${n}`} text={text} action={<Button title="К номерам" kind="secondary" onPress={onBack} />} />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      {toggle}
      {!item ? (
        <Empty
          mood="happy"
          title="Тренировка пройдена!"
          text="Ещё на шаг ближе к экзамену. Можно взять новую подборку или другой номер."
          action={
            <View style={{ gap: 10, alignSelf: "stretch" }}>
              <Button
                title="Ещё подборка"
                onPress={() => {
                  setIndex(0);
                  q.refetch();
                }}
              />
              <Button
                title="К номерам"
                kind="secondary"
                onPress={() => {
                  qc.invalidateQueries({ queryKey: ["practice-map"] });
                  onBack();
                }}
              />
            </View>
          }
        />
      ) : (
        <>
          <Row style={{ justifyContent: "space-between" }}>
            <T w="bold" color={C.inkSoft}>
              {index + 1} из {items.length} {plural(items.length, ["задачи", "задач", "задач"])}
            </T>
            <Pill text={item.skillTitle} bg={C.violetLight} color={C.violetText} />
          </Row>
          <Card>
            <ProblemCard key={item.problem.id} problem={item.problem} source="review" onSolved={() => {setSolvedNow(true); qc.invalidateQueries({queryKey:["practice-map"]});}} />
          </Card>
          <Button
            title={solvedNow ? "Дальше" : "Пропустить"}
            kind={solvedNow ? "primary" : "secondary"}
            onPress={() => {
              setSolvedNow(false);
              setIndex(index + 1);
              if (index + 1 >= items.length) qc.invalidateQueries({ queryKey: ["home"] });
            }}
          />
        </>
      )}
    </Screen>
  );
}
