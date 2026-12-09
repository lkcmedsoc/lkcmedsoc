// Committee and group colours: the same rules as the website (site/src/lib/tones.ts); keep the two in step.
// A body stores a tone name or a #rrggbb hex in records.bodies.color. Every tone takes white text. None are purple.
const SLOTS = {
  blue: '#1d4ed8',
  cyan: '#0e7490',
  teal: '#0f766e',
  green: '#15803d',
  amber: '#b45309',
  orange: '#c2410c',
  red: '#b91c1c',
  slate: '#475569',
} as const;
type Slot = keyof typeof SLOTS;
const NAMES = Object.keys(SLOTS) as Slot[];
const HEX = /^#[0-9a-fA-F]{6}$/;

const channel = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (rgb: number[]) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
function readable(hex: string): string {
  let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let n = 0; n < 40 && 1.05 / (luminance(rgb) + 0.05) < 4.5; n++) rgb = rgb.map((v) => Math.round(v * 0.95));
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
}
const alpha = (hex: string, a: number) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

export type Tone = { bg: string; tint: string };

/** toneFor(group.color, committee.color, group.name): the first stored colour wins, else a stable pick from the name. */
export function toneFor(...candidates: (string | null | undefined)[]): Tone {
  const name = String(candidates[candidates.length - 1] ?? '');
  for (const c of candidates.slice(0, -1)) {
    if (c && c in SLOTS) return { bg: SLOTS[c as Slot], tint: alpha(SLOTS[c as Slot], 0.12) };
    if (c && HEX.test(c)) { const h = readable(c.toLowerCase()); return { bg: h, tint: alpha(h, 0.12) }; }
  }
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (Math.imul(h, 31) + name.charCodeAt(i)) >>> 0;
  const bg = SLOTS[NAMES[h % NAMES.length]];
  return { bg, tint: alpha(bg, 0.12) };
}
