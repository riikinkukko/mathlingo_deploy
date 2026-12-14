import MathText from "@/components/MathText";
import { useCallback, useState } from "react";
import Animated, { LinearTransition } from "react-native-reanimated";
import { enter } from "@/components/motion";
import { Alert, Platform, Pressable, View } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { api, errorText } from "@/lib/api";
import type { MistakeItem } from "@/lib/types";
import { Card, Empty, ErrorBox, H1, H2, Loading, Row, Screen, T } from "@/components/ui";
import { Icon } from "@/components/Svg";
import ProblemCard from "@/components/ProblemCard";
import { C } from "@/theme";

/** «Мои ошибки» — задачи, где ошибался; перерешать можно прямо здесь. */
export default function MistakesScreen() {
  const q = useQuery({ queryKey: ["mistakes"], queryFn: () => api<{ items: MistakeItem[] }>("/api/m/mistakes?format=2027") });
  const [open, setOpen] = useState<string | null>(null);
  const [undo, setUndo] = useState<MistakeItem | null>(null);
  const { refetch } = q;
  useFocusEffect(useCallback(() => { void refetch(); }, [refetch]));
  const change = useMutation({
    mutationFn: ({ action, item }: { action: "hide" | "undo" | "clear"; item?: MistakeItem }) =>
      api("/api/m/mistakes", {
        body: { action, item: item ? { problemId: item.problem.id, revision: item.revision } : undefined },
      }),
    onSuccess: async (_, { action, item }) => {
      await refetch();
      setUndo(action === "hide" ? item ?? null : null);
      if (action === "hide") setOpen(null);
    },
  });
  function clearResolved() {
    const title = "Очистить исправленные ошибки?";
    const message = "История решений сохранится.";
    const clear = () => change.mutate({ action: "clear" });
    if (Platform.OS === "web") {
      if (globalThis.confirm(`${title} ${message}`)) clear();
      return;
    }
    Alert.alert(title, message, [
      { text: "Отмена", style: "cancel" },
      { text: "Очистить", style: "destructive", onPress: clear },
    ]);
  }

  if (q.isLoading && !q.data) return <Loading />;
  if (!q.data) return <Screen><ErrorBox message={errorText(q.error)} onRetry={() => q.refetch()} /></Screen>;
  const unresolved = q.data.items.filter((m) => !m.resolved);
  const resolved = q.data.items.filter((m) => m.resolved);

  const row = (m: MistakeItem) => {
    const isOpen = open === m.problem.id;
    return (
      <Card key={m.problem.id} style={{ gap: 10, borderColor: m.resolved ? C.lineSoft : C.coralLight, borderWidth: m.resolved ? 1 : 2 }}>
        <Pressable onPress={() => setOpen(isOpen ? null : m.problem.id)}>
          <Row style={{ alignItems: "flex-start" }}>
            <Icon name={m.resolved ? "Check" : "Close"} size={18} color={m.resolved ? C.pine : C.coral} />
            <View style={{ flex: 1, gap: 2 }}>
              {isOpen ? <MathText passive>{m.problem.text}</MathText> : <T numberOfLines={2}>{m.problem.text}</T>}
              <T size={12} color={C.inkSoft}>
                {m.chapterTitle} · {m.skillTitle}
              </T>
              {!m.resolved && m.lastWrongAnswer ? (
                <T size={12} color={C.coralText}>
                  Твой ответ: {m.lastWrongAnswer}
                </T>
              ) : null}
            </View>
            <T w="black" color={C.pineStrong}>
              {isOpen ? "▲" : "▼"}
            </T>
          </Row>
        </Pressable>
        {isOpen && !m.resolved ? <ProblemCard problem={m.problem} source="review" onSubmitted={() => { void refetch(); }} /> : null}
        <Pressable accessibilityRole="button" disabled={change.isPending} onPress={() => change.mutate({ action: "hide", item: m })}>
          <T size={13} color={C.inkSoft}>Убрать</T>
        </Pressable>
      </Card>
    );
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <H1>Мои ошибки</H1>
      <T color={C.inkSoft}>Задачи, где хотя бы раз ответил неверно. Нажми, чтобы перерешать.</T>
      {!!undo && <Row>
        <T color={C.inkSoft}>Ошибка убрана из списка</T>
        <Pressable accessibilityRole="button" disabled={change.isPending} onPress={() => change.mutate({ action: "undo", item: undo })}>
          <T w="bold" color={C.pineStrong}>Отменить</T>
        </Pressable>
      </Row>}
      {change.error && <ErrorBox message={errorText(change.error)} />}
      {q.data.items.length === 0 ? (
        <Empty mood="happy" title="Ошибок пока нет!" text="Или ты идеален, или ещё не начал 🙂" />
      ) : (
        <>
          {unresolved.length ? <H2 style={{ color: C.coralText }}>Активные · {unresolved.length}</H2> : null}
          {unresolved.map((m, i) => (
            <Animated.View key={m.problem.id} entering={enter(i)} layout={LinearTransition}>
              {row(m)}
            </Animated.View>
          ))}
          {resolved.length ? <Row style={{ justifyContent: "space-between" }}>
            <H2 style={{ color: C.pineStrong }}>Исправленные · {resolved.length}</H2>
            <Pressable accessibilityRole="button" disabled={change.isPending} onPress={clearResolved}>
              <T w="bold" color={C.pineStrong}>Очистить</T>
            </Pressable>
          </Row> : null}
          {resolved.map((m, i) => (
            <Animated.View key={m.problem.id} entering={enter(i + unresolved.length)} layout={LinearTransition}>
              {row(m)}
            </Animated.View>
          ))}
        </>
      )}
    </Screen>
  );
}
