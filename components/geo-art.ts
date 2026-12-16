export const GEO_VIEW_BOX = "0 0 120 132";

const pine = "#155C40";
const deep = "#0B422D";
const cream = "#FFF1DA";
const amber = "#F5A928";
const mint = "#8CCB74";

const eyes = {
  open: '<ellipse cx="45" cy="54" rx="3.3" ry="5.1"/><ellipse cx="71" cy="54" rx="3.3" ry="5.1"/>',
  joyful: '<path d="M39 55q6-9 12 0m14 0q6-9 12 0" fill="none" stroke-width="2.8"/>',
  curious: '<ellipse cx="47" cy="55" rx="3" ry="4.8"/><ellipse cx="72" cy="52" rx="3.3" ry="5.1"/><path d="M67 44q5-4 10 0" fill="none" stroke-width="2"/>',
  sleepy: '<path d="M39 54q6 5 12 0m14 0q6 5 12 0" fill="none" stroke-width="2.5"/>',
  worried: '<ellipse cx="45" cy="56" rx="3.2" ry="4.8"/><ellipse cx="71" cy="55" rx="3.2" ry="4.8"/><path d="M39 48q5-4 10-3m18 0q5-1 10 2" fill="none" stroke-width="2"/>',
  wide: '<ellipse cx="45" cy="54" rx="4" ry="6.2"/><ellipse cx="71" cy="54" rx="4" ry="6.2"/>',
  wink: '<ellipse cx="45" cy="54" rx="3.3" ry="5.1"/><path d="M65 55q6-7 12 0" fill="none" stroke-width="2.6"/>',
} as const;

const mouths = {
  smile: "M52 64q7 8 14 0",
  happy: "M50 63q9 12 18 0",
  thoughtful: "M54 65q6 4 12-1",
  sleepy: "M54 64q5 3 10 0",
  breath: "M55 63c0-5 8-5 8 0v4c0 5-8 5-8 0z",
} as const;

const leftArms = {
  rest: "M30 73Q19 79 15 91",
  up: "M30 76Q16 74 10 61",
  chest: "M30 77Q23 88 42 89",
} as const;

const rightArms = {
  rest: "M90 73Q101 79 105 91",
  wave: "M90 76Q106 72 108 60",
  up: "M90 76Q104 74 111 61",
  chin: "M87 81Q83 91 67 75",
  point: "M89 74Q106 70 112 65",
  chest: "M90 77Q97 88 78 89",
} as const;

const extras = {
  wave: `<path d="m103 44 2-5m5 9 4-4m0 9 4-2" fill="none" stroke="${pine}" stroke-width="2.5" stroke-linecap="round"/>`,
  sparkles: `<g class="geo-accent" fill="${mint}"><path d="M16 42q1 5 6 6-5 1-6 6-1-5-6-6 5-1 6-6Z"/><path d="M105 33q1.2 6 7 7-5.8 1-7 7-1.2-6-7-7 5.8-1 7-7Z"/></g>`,
  rest: `<path class="geo-accent" d="M94 40h8l-8 8h8m2-20h7l-7 7h7" fill="none" stroke="${pine}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`,
  surprise: `<path d="m101 37 3-5m4 10 5-3" fill="none" stroke="${amber}" stroke-width="2.8" stroke-linecap="round"/>`,
  heart: `<path class="geo-accent" d="M104 47c-13-8-7-15 0-10 7-5 13 2 0 10Z" fill="#DB826E"/>`,
  diagram: `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M87 98 101 72l15 26Z" stroke="${pine}" stroke-width="2.4"/><path d="M101 72v26m0-5h5v5" stroke="${mint}" stroke-width="1.9"/></g>`,
} as const;

interface Pose {
  eyes: keyof typeof eyes;
  mouth: keyof typeof mouths;
  right: keyof typeof rightArms;
  left?: keyof typeof leftArms;
  extra?: keyof typeof extras;
}

const poses = {
  idle: { eyes: "open", mouth: "smile", right: "rest" },
  happy: { eyes: "open", mouth: "happy", right: "wave", extra: "wave" },
  celebrating: { eyes: "joyful", mouth: "happy", left: "up", right: "up", extra: "sparkles" },
  thinking: { eyes: "curious", mouth: "thoughtful", right: "chin" },
  sleepy: { eyes: "sleepy", mouth: "sleepy", right: "rest", extra: "rest" },
  worried: { eyes: "worried", mouth: "thoughtful", right: "chin" },
  surprised: { eyes: "wide", mouth: "breath", left: "up", right: "rest", extra: "surprise" },
  wink: { eyes: "wink", mouth: "smile", right: "wave" },
  love: { eyes: "joyful", mouth: "smile", left: "chest", right: "chest", extra: "heart" },
  hint: { eyes: "curious", mouth: "smile", right: "point", extra: "diagram" },
} satisfies Record<string, Pose>;

export type MascotMood = keyof typeof poses;
export const MASCOT_MOODS = Object.keys(poses) as MascotMood[];

// Разметка составляется только из констант. Веб и генератор мобильных SVG используют один рисунок.
export function geoArtwork(mood: MascotMood): string {
  const { eyes: gaze, mouth, right, left = "rest", extra }: Pose = poses[mood];
  const leftArm = `<path d="${leftArms[left]}" />`;
  const rightArm = `<path class="${right === "wave" ? "geo-wave" : ""}" d="${rightArms[right]}" />`;
  const frontRight = right === "chin" || right === "chest";
  const frontLeft = left === "chest";
  const placement = mood === "hint" ? ' transform="translate(-3 9) scale(.79)"' : "";

  return `<g${placement}><g class="geo-body">
  <path d="M54 20q-2 0-1-2l5-9q2-3 4 0l5 9q1 2-1 2Z" fill="${amber}"/>
  <g fill="${deep}"><path d="M42 109q-10 2-11 9-1 4 9 4 12 0 13-6l-1-7Z"/><path d="M68 109q12 0 17 8 3 5-7 5-12 1-13-6Z"/></g>
  <g class="geo-arms" fill="none" stroke="${pine}" stroke-width="11" stroke-linecap="round">${frontLeft ? "" : leftArm}${frontRight ? "" : rightArm}</g>
  <path d="M60 25C81 25 99 52 100 78c1 27-14 39-40 39S19 105 20 78c1-26 19-53 40-53Z" fill="${pine}"/>
  <path d="M60 30c17 0 30 20 33 38 2 11-16 14-33 14s-35-3-33-14c3-18 16-38 33-38Z" fill="${cream}"/>
  <g class="${gaze === "open" || gaze === "wide" ? "geo-blink" : "geo-gaze"}" fill="${deep}" stroke="${deep}" stroke-linecap="round">${eyes[gaze]}</g>
  <path d="${mouths[mouth]}" fill="${mouth === "breath" ? deep : "none"}" stroke="${deep}" stroke-width="2.7" stroke-linecap="round"/>
  <g fill="none" stroke="${pine}" stroke-width="11" stroke-linecap="round">${frontLeft ? leftArm : ""}${frontRight ? rightArm : ""}</g>
  </g></g>${extra ? extras[extra] : ""}`;
}
