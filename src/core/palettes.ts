// 色位顺序也是指导速查表的列顺序，深色填充须结合实际文字颜色复核。
export const roles = [
  "primary",
  "secondary",
  "accent",
  "warning",
  "neutral",
  "surface",
  "border",
  "text",
] as const;
function palette(id: string, ...colors: string[]) {
  return {
    id,
    colors: Object.fromEntries(roles.map((role, i) => [role, "#" + colors[i]])),
  };
}
export const palettes = [
  palette(
    "okabe-ito-academic",
    "0072B2",
    "009E73",
    "E69F00",
    "D55E00",
    "667085",
    "FFFFFF",
    "334155",
    "111827",
  ),
  palette(
    "paul-tol-bright",
    "4477AA",
    "228833",
    "AA3377",
    "CCBB44",
    "666666",
    "FFFFFF",
    "334155",
    "111827",
  ),
  palette(
    "ieee-nature-contrast",
    "004488",
    "006D77",
    "EEAA33",
    "BB3311",
    "64748B",
    "F8FAFC",
    "27364B",
    "101828",
  ),
];
export function getPalette(id: string) {
  const item = palettes.find((p) => p.id === id);
  if (!item) throw Error("未知色板 " + id);
  return item;
}
