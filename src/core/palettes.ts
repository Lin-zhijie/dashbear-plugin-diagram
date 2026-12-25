// ThemeSpec v2：语义色槽 + 发表赛道 + 合法白名单，完整兼容旧版 roles / palettes / getPalette 接口。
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

export type PaletteRole = (typeof roles)[number];

export const TRACKS = [
  "proposal-clean",
  "paper-arch",
  "journal-mechanism",
] as const;

export type VisualTrack = (typeof TRACKS)[number];

export interface ThemeTokens {
  canvas: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderMuted: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryTint: string;
  secondary: string;
  secondaryTint: string;
  accent: string;
  accentTint: string;
  warning: string;
  warningTint: string;
  tagFill: string;
  tagText: string;
  busFill: string;
  busStroke: string;
}

export interface ThemeDefaults {
  rounded: 0 | 1;
  arcSize: number;
  strokeWidth: number;
  mainArrowWidth: number;
  fontFamily: string;
  titleFontSize: number;
  nodeFontSize: number;
  subFontSize: number;
}

export interface ThemeSpec {
  id: string;
  name: string;
  track: VisualTrack;
  description: string;
  /** 兼容旧版 8 色位字典 */
  colors: Record<PaletteRole, string>;
  tokens: ThemeTokens;
  defaults: ThemeDefaults;
  /** 本主题允许的全部十六进制色值（大写，含 #FFFFFF 与合法 tint），用于 Check v2 零假阳性校色 */
  allowedColors: string[];
}

function normHex(hex: string): string {
  const s = hex.trim().toUpperCase();
  return s.startsWith("#") ? s : `#${s}`;
}

/** 将主色与纯白线性混合生成极浅衬底（tint），保证深色正文高对比可读。 */
function tintHex(hex: string, weight = 0.9): string {
  const clean = normHex(hex).slice(1);
  const channels = [0, 2, 4].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16);
    return Math.round(c * (1 - weight) + 255 * weight)
      .toString(16)
      .padStart(2, "0");
  });
  return ("#" + channels.join("")).toUpperCase();
}

function makeTheme(spec: {
  id: string;
  name: string;
  track: VisualTrack;
  description: string;
  tokens: ThemeTokens;
  defaults: ThemeDefaults;
  neutral?: string;
  extraAllowed?: string[];
}): ThemeSpec {
  const tokens = Object.fromEntries(
    Object.entries(spec.tokens).map(([k, v]) => [k, normHex(v)]),
  ) as unknown as ThemeTokens;
  const neutral = normHex(spec.neutral ?? tokens.textMuted);
  const colors: Record<PaletteRole, string> = {
    primary: tokens.primary,
    secondary: tokens.secondary,
    accent: tokens.accent,
    warning: tokens.warning,
    neutral,
    surface: tokens.surface,
    border: tokens.border,
    text: tokens.text,
  };
  const allowedColors = [
    ...new Set([
      "#FFFFFF",
      "#000000",
      ...Object.values(colors),
      ...Object.values(tokens),
      ...(spec.extraAllowed ?? []).map(normHex),
    ]),
  ];
  return {
    id: spec.id,
    name: spec.name,
    track: spec.track,
    description: spec.description,
    colors,
    tokens,
    defaults: spec.defaults,
    allowedColors,
  };
}

const DEFAULT_FONT = "Microsoft YaHei, PingFang SC, Arial, sans-serif";

export const PROPOSAL_SOLEMN_FAMILY_IDS = [
  "proposal-solemn",
  "proposal-solemn-navy",
  "proposal-solemn-teal",
  "proposal-solemn-crimson",
  "proposal-solemn-bronze",
  "proposal-solemn-indigo",
] as const;

export const palettes: ThemeSpec[] = [
  makeTheme({
    id: "paper-arch",
    name: "顶会系统与芯片架构",
    track: "paper-arch",
    description:
      "对标 Occamy/FlowTurbo/Tonic：极浅中性域底 + 清晰深灰边框 + 四功能域克制浅底与宽总线灰。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F8FAFC",
      border: "#334155",
      borderMuted: "#94A3B8",
      text: "#0F172A",
      textMuted: "#475569",
      primary: "#1D4ED8",
      primaryTint: "#EFF6FF",
      secondary: "#0F766E",
      secondaryTint: "#F0FDFA",
      accent: "#D97706",
      accentTint: "#FFFBEB",
      warning: "#DC2626",
      warningTint: "#FEF2F2",
      tagFill: "#E2E8F0",
      tagText: "#1E293B",
      busFill: "#CBD5E1",
      busStroke: "#334155",
    },
    defaults: {
      rounded: 1,
      arcSize: 2,
      strokeWidth: 1.4,
      mainArrowWidth: 16,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 16,
      nodeFontSize: 14,
      subFontSize: 13,
    },
    extraAllowed: ["#F1F5F9", "#E2E8F0", "#DBEAFE", "#CCFBF1", "#FEF3C7", "#111827"],
  }),
  makeTheme({
    id: "proposal-clean",
    name: "申报书朴素结构",
    track: "proposal-clean",
    description:
      "对标高质量国家级基金/重点研发申报书：纯白底锐角炭黑框 + 沉稳冷灰蓝浮签 + 深藏青/公务深蓝/深铁灰粗空心箭头（去糖果化，深绛红仅作边框/红线强调）。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F8FAFC",
      border: "#0F172A",
      borderMuted: "#64748B",
      text: "#0F172A",
      textMuted: "#334155",
      primary: "#1D4ED8",
      primaryTint: "#EFF6FF",
      secondary: "#334155",
      secondaryTint: "#F1F5F9",
      accent: "#1E3A5F",
      accentTint: "#E2E8F0",
      warning: "#B91C1C",
      warningTint: "#F8FAFC",
      tagFill: "#E2E8F0",
      tagText: "#0F172A",
      busFill: "#CBD5E1",
      busStroke: "#0F172A",
    },
    defaults: {
      rounded: 0,
      arcSize: 0,
      strokeWidth: 1.5,
      mainArrowWidth: 18,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 17,
      nodeFontSize: 15,
      subFontSize: 13,
    },
    extraAllowed: [
      "#F1F5F9",
      "#E2E8F0",
      "#CBD5E1",
      "#475569",
      "#1E293B",
      "#111827",
      "#F3F4F6",
      "#E5E7EB",
      "#374151",
      "#6B7280",
      // 兼容 sandwich 三明治语义槽（暖金难点 / 淡绿成果产出，沉稳档案色）
      "#FFFBEB",
      "#FEF3C7",
      "#B45309",
      "#92400E",
      "#ECFDF5",
      "#F0FDF4",
      "#166534",
      "#0F766E",
    ],
  }),
  makeTheme({
    id: "proposal-solemn",
    name: "重点研发严肃工程",
    track: "proposal-clean",
    description:
      "对标国家重点研发计划与重大工程申报书：纯白底 + 炭黑/深藏青锐角硬框 + 极浅冷灰底槽与金属冷灰总线 + 唯一权威公务深蓝主色 + 极克制深绛红描边。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F8FAFC",
      border: "#0F172A",
      borderMuted: "#64748B",
      text: "#0F172A",
      textMuted: "#334155",
      primary: "#1E3A5F",
      primaryTint: "#F1F5F9",
      secondary: "#1D4ED8",
      secondaryTint: "#EFF6FF",
      accent: "#334155",
      accentTint: "#E2E8F0",
      warning: "#B91C1C",
      warningTint: "#FFFFFF",
      tagFill: "#E2E8F0",
      tagText: "#0F172A",
      busFill: "#CBD5E1",
      busStroke: "#1E3A5F",
    },
    defaults: {
      rounded: 0,
      arcSize: 0,
      strokeWidth: 1.6,
      mainArrowWidth: 18,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 17,
      nodeFontSize: 15,
      subFontSize: 13,
    },
    extraAllowed: [
      "#F1F5F9",
      "#E2E8F0",
      "#CBD5E1",
      "#94A3B8",
      "#475569",
      "#1E293B",
      "#111827",
      // 兼容 proposal-solemn-family 五套严肃多色系族（公务深藏青/国防深墨青/炭黑深绛红/暗赭古铜/深靛冷岩紫）
      "#EEF3F8",
      "#1B4D4B",
      "#EDF3F2",
      "#8B2635",
      "#F8F5F5",
      "#7C5821",
      "#F6F4EF",
      "#3B3355",
      "#F2F1F6",
      // 兼容 sandwich 三明治语义槽（暖金难点 / 淡绿成果产出，沉稳档案色）
      "#FFFBEB",
      "#FEF3C7",
      "#B45309",
      "#92400E",
      "#ECFDF5",
      "#F0FDF4",
      "#166534",
      "#0F766E",
    ],
  }),
  makeTheme({
    id: "proposal-solemn-navy",
    name: "严肃族·公务深藏青",
    track: "proposal-clean",
    description:
      "重点研发严肃多色系族之一：公务深藏青（#1E3A5F）+ 极浅蓝灰底（#EEF3F8），适合总体架构、全栈蓝图与主干路线。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F8FAFC",
      border: "#1E3A5F",
      borderMuted: "#64748B",
      text: "#0F172A",
      textMuted: "#334155",
      primary: "#1E3A5F",
      primaryTint: "#EEF3F8",
      secondary: "#334155",
      secondaryTint: "#F1F5F9",
      accent: "#1D4ED8",
      accentTint: "#EFF6FF",
      warning: "#8B2635",
      warningTint: "#F8F5F5",
      tagFill: "#E2E8F0",
      tagText: "#0F172A",
      busFill: "#CBD5E1",
      busStroke: "#1E3A5F",
    },
    defaults: {
      rounded: 0,
      arcSize: 0,
      strokeWidth: 1.6,
      mainArrowWidth: 18,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 17,
      nodeFontSize: 15,
      subFontSize: 13,
    },
    extraAllowed: ["#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#475569", "#1E293B", "#111827"],
  }),
  makeTheme({
    id: "proposal-solemn-teal",
    name: "严肃族·国防深墨青",
    track: "proposal-clean",
    description:
      "重点研发严肃多色系族之一：国防深墨青（#1B4D4B）+ 极浅冷青底（#EDF3F2），适合芯片微架构、协议栈与关键技术机理图。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F7FAFA",
      border: "#1B4D4B",
      borderMuted: "#64748B",
      text: "#0F172A",
      textMuted: "#334155",
      primary: "#1B4D4B",
      primaryTint: "#EDF3F2",
      secondary: "#334155",
      secondaryTint: "#F1F5F9",
      accent: "#0F766E",
      accentTint: "#F0FDFA",
      warning: "#8B2635",
      warningTint: "#F8F5F5",
      tagFill: "#E2E8F0",
      tagText: "#0F172A",
      busFill: "#CBD5E1",
      busStroke: "#1B4D4B",
    },
    defaults: {
      rounded: 0,
      arcSize: 0,
      strokeWidth: 1.6,
      mainArrowWidth: 18,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 17,
      nodeFontSize: 15,
      subFontSize: 13,
    },
    extraAllowed: ["#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#475569", "#1E293B", "#111827"],
  }),
  makeTheme({
    id: "proposal-solemn-crimson",
    name: "严肃族·炭黑深绛红",
    track: "proposal-clean",
    description:
      "重点研发严肃多色系族之一：工程炭黑（#111827）+ 深绛红强调（#8B2635），适合瓶颈代差分析、痛点剖析与风控机制图。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F9FAFB",
      border: "#111827",
      borderMuted: "#6B7280",
      text: "#111827",
      textMuted: "#374151",
      primary: "#8B2635",
      primaryTint: "#F8F5F5",
      secondary: "#374151",
      secondaryTint: "#F3F4F6",
      accent: "#1E3A5F",
      accentTint: "#EEF3F8",
      warning: "#991B1B",
      warningTint: "#FEF2F2",
      tagFill: "#E5E7EB",
      tagText: "#111827",
      busFill: "#D1D5DB",
      busStroke: "#111827",
    },
    defaults: {
      rounded: 0,
      arcSize: 0,
      strokeWidth: 1.6,
      mainArrowWidth: 18,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 17,
      nodeFontSize: 15,
      subFontSize: 13,
    },
    extraAllowed: ["#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#475569", "#1E293B", "#0F172A"],
  }),
  makeTheme({
    id: "proposal-solemn-bronze",
    name: "严肃族·暗赭古铜",
    track: "proposal-clean",
    description:
      "重点研发严肃多色系族之一：典雅暗赭古铜（#7C5821）+ 素雅暖灰底（#F6F4EF），适合课题分工、里程碑 TRL 甘特与经费治理图。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#FAF9F6",
      border: "#334155",
      borderMuted: "#78716C",
      text: "#1C1917",
      textMuted: "#44403C",
      primary: "#7C5821",
      primaryTint: "#F6F4EF",
      secondary: "#44403C",
      secondaryTint: "#F5F5F4",
      accent: "#1E3A5F",
      accentTint: "#EEF3F8",
      warning: "#8B2635",
      warningTint: "#F8F5F5",
      tagFill: "#E7E5E4",
      tagText: "#1C1917",
      busFill: "#D6D3D1",
      busStroke: "#57534E",
    },
    defaults: {
      rounded: 0,
      arcSize: 0,
      strokeWidth: 1.6,
      mainArrowWidth: 18,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 17,
      nodeFontSize: 15,
      subFontSize: 13,
    },
    extraAllowed: ["#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#475569", "#1E293B", "#0F172A", "#111827"],
  }),
  makeTheme({
    id: "proposal-solemn-indigo",
    name: "严肃族·深靛冷岩紫炭",
    track: "proposal-clean",
    description:
      "重点研发严肃多色系族之一：深靛冷岩紫炭（#3B3355）+ 极浅岩灰底（#F2F1F6），适合集群拓扑、软件协议栈与测试验证闭环图。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F8F8FB",
      border: "#3B3355",
      borderMuted: "#64748B",
      text: "#0F172A",
      textMuted: "#334155",
      primary: "#3B3355",
      primaryTint: "#F2F1F6",
      secondary: "#334155",
      secondaryTint: "#F1F5F9",
      accent: "#1E3A5F",
      accentTint: "#EEF3F8",
      warning: "#8B2635",
      warningTint: "#F8F5F5",
      tagFill: "#E2E8F0",
      tagText: "#0F172A",
      busFill: "#CBD5E1",
      busStroke: "#3B3355",
    },
    defaults: {
      rounded: 0,
      arcSize: 0,
      strokeWidth: 1.6,
      mainArrowWidth: 18,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 17,
      nodeFontSize: 15,
      subFontSize: 13,
    },
    extraAllowed: ["#F1F5F9", "#E2E8F0", "#CBD5E1", "#94A3B8", "#475569", "#1E293B", "#111827"],
  }),
  makeTheme({
    id: "topconf-mono-accent",
    name: "顶会极简黑白单强调",
    track: "paper-arch",
    description:
      "对标 SRNIC/OBM/Dorado：90% 黑白灰骨架 + 单一电光蓝/珊瑚红高亮创新差量，灰度打印零损失。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F9FAFB",
      border: "#1E293B",
      borderMuted: "#94A3B8",
      text: "#0F172A",
      textMuted: "#475569",
      primary: "#2563EB",
      primaryTint: "#EFF6FF",
      secondary: "#475569",
      secondaryTint: "#F1F5F9",
      accent: "#E11D48",
      accentTint: "#FFF1F2",
      warning: "#B91C1C",
      warningTint: "#FEF2F2",
      tagFill: "#F1F5F9",
      tagText: "#0F172A",
      busFill: "#E2E8F0",
      busStroke: "#1E293B",
    },
    defaults: {
      rounded: 1,
      arcSize: 4,
      strokeWidth: 1.3,
      mainArrowWidth: 15,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 15,
      nodeFontSize: 12,
      subFontSize: 11,
    },
    extraAllowed: ["#E2E8F0", "#CBD5E1", "#64748B"],
  }),
  makeTheme({
    id: "flow-minimal",
    name: "极简算法与流程",
    track: "journal-mechanism",
    description:
      "纯白底 + 三阶中性灰 + 深海蓝主路径与暖橙决策/回环高亮，适合算法流程与机制状态机。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F8FAFC",
      border: "#1E293B",
      borderMuted: "#94A3B8",
      text: "#0F172A",
      textMuted: "#475569",
      primary: "#0F4C81",
      primaryTint: "#EEF4FA",
      secondary: "#334155",
      secondaryTint: "#F1F5F9",
      accent: "#C2410C",
      accentTint: "#FFF7ED",
      warning: "#B91C1C",
      warningTint: "#FEF2F2",
      tagFill: "#EEF4FA",
      tagText: "#0F4C81",
      busFill: "#E2E8F0",
      busStroke: "#334155",
    },
    defaults: {
      rounded: 1,
      arcSize: 8,
      strokeWidth: 1.4,
      mainArrowWidth: 14,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 15,
      nodeFontSize: 12,
      subFontSize: 11,
    },
    extraAllowed: ["#E2E8F0", "#CBD5E1"],
  }),
  makeTheme({
    id: "journal-soft",
    name: "顶刊柔和学术",
    track: "journal-mechanism",
    description:
      "对标 Nature/Science/TPAMI：低饱和柔和色带、高呼吸留白与清晰图文分工，适合综述与机理图。",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#FAFAF9",
      border: "#3F3F46",
      borderMuted: "#A1A1AA",
      text: "#18181B",
      textMuted: "#52525B",
      primary: "#3B6E8C",
      primaryTint: "#F0F5F8",
      secondary: "#4A8B71",
      secondaryTint: "#F1F7F4",
      accent: "#C48A3A",
      accentTint: "#FBF6EE",
      warning: "#B5534C",
      warningTint: "#FAF1F0",
      tagFill: "#F4F4F5",
      tagText: "#27272A",
      busFill: "#E4E4E7",
      busStroke: "#52525B",
    },
    defaults: {
      rounded: 1,
      arcSize: 6,
      strokeWidth: 1.25,
      mainArrowWidth: 14,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 15,
      nodeFontSize: 12,
      subFontSize: 11,
    },
    extraAllowed: ["#E4E4E7", "#D4D4D8"],
  }),
  // 兼容旧 3 套学术色盲友好方案，并自动补齐合法浅底 tint 与 #FFFFFF 白名单。
  makeTheme({
    id: "okabe-ito-academic",
    name: "Okabe-Ito 学术色盲友好（兼容）",
    track: "paper-arch",
    description: "经典 Okabe-Ito 色盲友好 8 色方案，已补齐浅底 tint 与纯白白名单。",
    neutral: "#667085",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F8FAFC",
      border: "#334155",
      borderMuted: "#94A3B8",
      text: "#111827",
      textMuted: "#667085",
      primary: "#0072B2",
      primaryTint: tintHex("#0072B2", 0.9),
      secondary: "#009E73",
      secondaryTint: tintHex("#009E73", 0.9),
      accent: "#E69F00",
      accentTint: tintHex("#E69F00", 0.88),
      warning: "#D55E00",
      warningTint: tintHex("#D55E00", 0.9),
      tagFill: tintHex("#E69F00", 0.82),
      tagText: "#111827",
      busFill: "#CBD5E1",
      busStroke: "#334155",
    },
    defaults: {
      rounded: 1,
      arcSize: 6,
      strokeWidth: 1.4,
      mainArrowWidth: 16,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 15,
      nodeFontSize: 12,
      subFontSize: 11,
    },
  }),
  makeTheme({
    id: "paul-tol-bright",
    name: "Paul Tol 明快学术（兼容）",
    track: "paper-arch",
    description: "Paul Tol Bright 色盲友好方案，已补齐浅底 tint 与纯白白名单。",
    neutral: "#666666",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#FFFFFF",
      surfaceAlt: "#F8FAFC",
      border: "#334155",
      borderMuted: "#94A3B8",
      text: "#111827",
      textMuted: "#666666",
      primary: "#4477AA",
      primaryTint: tintHex("#4477AA", 0.9),
      secondary: "#228833",
      secondaryTint: tintHex("#228833", 0.9),
      accent: "#AA3377",
      accentTint: tintHex("#AA3377", 0.9),
      warning: "#CCBB44",
      warningTint: tintHex("#CCBB44", 0.86),
      tagFill: tintHex("#CCBB44", 0.78),
      tagText: "#111827",
      busFill: "#CBD5E1",
      busStroke: "#334155",
    },
    defaults: {
      rounded: 1,
      arcSize: 6,
      strokeWidth: 1.4,
      mainArrowWidth: 16,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 15,
      nodeFontSize: 12,
      subFontSize: 11,
    },
  }),
  makeTheme({
    id: "ieee-nature-contrast",
    name: "IEEE / Nature 高对比（兼容）",
    track: "paper-arch",
    description: "IEEE/Nature 高对比学术方案，已修复 #FFFFFF 白名单并补齐浅底 tint。",
    neutral: "#64748B",
    tokens: {
      canvas: "#FFFFFF",
      surface: "#F8FAFC",
      surfaceAlt: "#F1F5F9",
      border: "#27364B",
      borderMuted: "#94A3B8",
      text: "#101828",
      textMuted: "#64748B",
      primary: "#004488",
      primaryTint: tintHex("#004488", 0.9),
      secondary: "#006D77",
      secondaryTint: tintHex("#006D77", 0.9),
      accent: "#EEAA33",
      accentTint: tintHex("#EEAA33", 0.86),
      warning: "#BB3311",
      warningTint: tintHex("#BB3311", 0.9),
      tagFill: tintHex("#EEAA33", 0.8),
      tagText: "#101828",
      busFill: "#CBD5E1",
      busStroke: "#27364B",
    },
    defaults: {
      rounded: 1,
      arcSize: 6,
      strokeWidth: 1.4,
      mainArrowWidth: 16,
      fontFamily: DEFAULT_FONT,
      titleFontSize: 15,
      nodeFontSize: 12,
      subFontSize: 11,
    },
  }),
];

export function getPalette(id: string): ThemeSpec {
  const item = palettes.find((p) => p.id === id);
  if (!item) throw Error("未知色板 " + id);
  return item;
}

export const getTheme = getPalette;

export function defaultThemeForTrack(track: VisualTrack): ThemeSpec {
  if (track === "proposal-clean") return getTheme("proposal-clean");
  if (track === "journal-mechanism") return getTheme("journal-soft");
  return getTheme("paper-arch");
}
