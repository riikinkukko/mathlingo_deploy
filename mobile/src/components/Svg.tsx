import { memo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View, useWindowDimensions, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { ICONS, MASCOT, type IconName, type MascotMood } from "@/assets/svg";
import { C } from "@/theme";

export const Icon = memo(function Icon({ name, size = 22, color = C.ink }: { name: IconName; size?: number; color?: string }) {
  return <SvgXml xml={ICONS[name]} width={size} height={size} color={color} />;
});

export const Mascot = memo(function Mascot({ mood = "idle", size = 96 }: { mood?: MascotMood; size?: number }) {
  return <SvgXml xml={MASCOT[mood]} width={size} height={(size * 132) / 120} />;
});

function viewBoxRatio(svg: string): number {
  const m = /viewBox="([\d.\s-]+)"/.exec(svg);
  if (!m) return 2 / 3;
  const [, , w, h] = m[1].trim().split(/\s+/).map(Number);
  return w > 0 && h > 0 ? h / w : 2 / 3;
}

/** Чертёж задачи (SVG с сервера): по ширине контейнера, с пропорциями viewBox. */
export const Diagram = memo(function Diagram({ svg, maxHeight = 380, style }: { svg: string; maxHeight?: number; style?: ViewStyle }) {
  const ratio = viewBoxRatio(svg);
  const { width, height } = useWindowDimensions();
  const [zoom, setZoom] = useState(0);
  const close = () => setZoom(0);
  const w = Math.max(100, Math.min(width - 32, (height - 150) / ratio)) * zoom;
  const control = { color: C.pineDark, fontSize: 16, padding: 12, fontWeight: "600" } as const;
  return (
    <View style={[{ backgroundColor: C.white, borderRadius: 16, borderWidth: 1, borderColor: C.lineSoft, padding: 8 }, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Увеличить рисунок"
        style={{ alignItems: "center" }} onPress={e => { e.stopPropagation(); setZoom(1.5); }}>
        <View style={{ width: "100%", maxWidth: maxHeight / ratio, aspectRatio: 1 / ratio }}>
          <SvgXml xml={svg} width="100%" height="100%" />
        </View>
        <Text style={control}>Увеличить рисунок</Text>
      </Pressable>
      {zoom > 0 && (
        <Modal visible animationType="fade" onRequestClose={close}>
          <SafeAreaView style={{ flex: 1, backgroundColor: C.white }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-around" }}>
              <Pressable accessibilityLabel="Уменьшить" disabled={zoom <= 1} onPress={() => setZoom(zoom - .5)}>
                <Text style={control}>−</Text>
              </Pressable>
              <Text style={control}>{zoom * 100}%</Text>
              <Pressable accessibilityLabel="Увеличить" disabled={zoom >= 3} onPress={() => setZoom(zoom + .5)}>
                <Text style={control}>+</Text>
              </Pressable>
              <Pressable onPress={close}><Text style={control}>Закрыть</Text></Pressable>
            </View>
            <ScrollView nestedScrollEnabled contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
              <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center" }}>
                <SvgXml xml={svg} width={w} height={w * ratio} />
              </ScrollView>
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
});
