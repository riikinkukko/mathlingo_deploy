"use client";

import { useEffect, useRef, useState } from "react";
import { GEO_VIEW_BOX, geoArtwork, type MascotMood } from "./geo-art";

export type { MascotMood } from "./geo-art";

const PHRASES = [
  "Геометрия — это не страшно, это красиво!",
  "Ты справишься, я в тебя верю 💚",
  "Каждая решённая задача — это +1 к уверенности на экзамене.",
  "Застрял? Открой теорию — там есть подсказка.",
  "Ошибка — это просто способ узнать что-то новое.",
  "Продолжай в том же духе!",
  "Треугольники — моя любимая тема. А твоя?",
  "Маленькими шагами к большому результату.",
];

export default function Mascot({
  mood = "idle",
  size = 96,
  className = "",
  interactive = false,
  float = true,
}: {
  mood?: MascotMood;
  size?: number;
  className?: string;
  interactive?: boolean;
  float?: boolean;
}) {
  const [phrase, setPhrase] = useState<string | null>(null);
  const hidePhrase = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(hidePhrase.current), []);

  function showPhrase() {
    window.clearTimeout(hidePhrase.current);
    setPhrase(PHRASES[Math.floor(Math.random() * PHRASES.length)]);
    hidePhrase.current = window.setTimeout(() => setPhrase(null), 3200);
  }

  const art = (
    <svg
      key={mood}
      viewBox={GEO_VIEW_BOX}
      data-mood={mood}
      className={`geo-art h-full w-full select-none ${float ? "geo-float" : ""}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: geoArtwork(mood) }}
    />
  );

  return (
    <div className={`relative inline-block ${className}`} style={{ width: size, height: size }}>
      {interactive ? (
        <button
          type="button"
          aria-label="Реплика Гео"
          onClick={showPhrase}
          className="block h-full w-full cursor-pointer rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-pine-dark motion-safe:active:scale-90"
        >
          {art}
        </button>
      ) : art}
      {phrase && (
        <div role="status" className="absolute left-0 top-full z-20 mt-2 w-48 rounded-2xl bg-white px-3.5 py-2.5 text-center text-xs font-bold text-ink shadow-soft motion-safe:animate-scale-in">
          <span className="absolute bottom-full left-4 h-3 w-3 -translate-y-1.5 rotate-45 bg-white" />
          {phrase}
        </div>
      )}
    </div>
  );
}
