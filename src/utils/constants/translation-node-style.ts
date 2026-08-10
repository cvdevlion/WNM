export const DEFAULT_TRANSLATION_NODE_STYLE = "default"
export const TRANSLATION_NODE_STYLE_ON_INSTALLED = "textColor"
export const DEFAULT_TRANSLATION_TEXT_COLOR = "#176e69"
export const DEFAULT_TRANSLATION_FONT_FAMILY = "inherit"

export const TRANSLATION_FONT_FAMILIES = [
  "inherit",
  "sans",
  "serif",
  "kai",
  "fangsong",
  "lisu",
] as const

export const TRANSLATION_FONT_STACKS = {
  inherit: "inherit",
  sans: '"PingFang SC", "Microsoft YaHei", "Source Han Sans SC", "Noto Sans CJK SC", "Noto Sans SC", sans-serif',
  serif:
    '"Songti SC", "SimSun", "STSong", "Source Han Serif SC", "Noto Serif CJK SC", "Noto Serif SC", serif',
  kai: '"Kaiti SC", "KaiTi", "STKaiti", "FZKai-Z03", "Noto Serif CJK SC", serif',
  fangsong: '"FangSong", "STFangsong", "FangSong_GB2312", "Noto Serif CJK SC", serif',
  lisu: '"LiSu", "STLiti", "FZLiShu-S01", "FZLiShu-S01S", "Noto Serif CJK SC", serif',
} as const

export const TRANSLATION_NODE_STYLE = [
  DEFAULT_TRANSLATION_NODE_STYLE,
  "blur",
  "blockquote",
  "weakened",
  "dashedLine",
  "border",
  "textColor",
  "background",
] as const

export const CUSTOM_TRANSLATION_NODE_ATTRIBUTE = "read-frog-custom-translation-style"
