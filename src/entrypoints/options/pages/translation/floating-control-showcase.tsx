import type { ReadingControlIconStyle, ReadingControlSize } from "@/types/config/translate"
import { useAtom } from "jotai"
import { useState } from "react"
import { ReadingControlEmblem } from "@/components/reading-control-emblem"
import { Switch } from "@/components/ui/base-ui/switch"
import { Icon } from "@/components/ui/icon"
import {
  READING_CONTROL_ICON_STYLES,
  READING_CONTROL_SIZES,
  resolveReadingControlConfig,
} from "@/types/config/translate"
import { configFieldsAtomMap } from "@/utils/atoms/config"
import { i18n } from "@/utils/i18n"

const FONT_STACK_MAP: Record<string, string | undefined> = {
  inherit: undefined,
  sans: '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
  serif: '"Songti SC", "SimSun", "STSong", "Noto Serif CJK SC", serif',
  kai: '"Kaiti SC", "KaiTi", "STKaiti", serif',
  fangsong: '"FangSong", "STFangsong", "FangSong_GB2312", serif',
  lisu: '"LiSu", "STLiti", "FZLiShu-S01", serif',
}

const SIZE_LABEL_KEYS: Record<
  ReadingControlSize,
  | "options.translation.translationStyle.readingControlStudio.sizes.compact"
  | "options.translation.translationStyle.readingControlStudio.sizes.standard"
  | "options.translation.translationStyle.readingControlStudio.sizes.large"
> = {
  compact: "options.translation.translationStyle.readingControlStudio.sizes.compact",
  standard: "options.translation.translationStyle.readingControlStudio.sizes.standard",
  large: "options.translation.translationStyle.readingControlStudio.sizes.large",
}

const ICON_LABEL_KEYS: Record<
  ReadingControlIconStyle,
  | "options.translation.translationStyle.readingControlStudio.iconStyles.seal"
  | "options.translation.translationStyle.readingControlStudio.iconStyles.orb"
  | "options.translation.translationStyle.readingControlStudio.iconStyles.minimal"
  | "options.translation.translationStyle.readingControlStudio.iconStyles.mascot"
> = {
  seal: "options.translation.translationStyle.readingControlStudio.iconStyles.seal",
  orb: "options.translation.translationStyle.readingControlStudio.iconStyles.orb",
  minimal: "options.translation.translationStyle.readingControlStudio.iconStyles.minimal",
  mascot: "options.translation.translationStyle.readingControlStudio.iconStyles.mascot",
}

const MASCOT_SRC = "/icon/48.png"

/**
 * Interactive Floating Window Studio at the top of Page Translation settings.
 * Lets users toggle the floating control, customize its size, emblem pattern,
 * and opacity, and click the live widget to test collapse, expand, mode switching,
 * and one-click dismissal in real time.
 */
export function PageTranslationShowcase() {
  const [translateConfig, setTranslateConfig] = useAtom(configFieldsAtomMap.translate)
  const [previewCollapsed, setPreviewCollapsed] = useState(false)

  const rc = resolveReadingControlConfig(translateConfig.readingControl)
  const isBilingual = translateConfig.mode === "bilingual"
  const { color, fontFamily } = translateConfig.translationNodeStyle

  const updateReadingControl = (patch: Partial<typeof rc>) => {
    void setTranslateConfig({
      readingControl: {
        ...translateConfig.readingControl,
        ...patch,
      },
    })
  }

  const activeModeIndex = isBilingual ? 1 : 2

  return (
    <section
      className="floating-studio"
      aria-label={i18n.t("options.translation.translationStyle.readingControlStudio.title")}
    >
      <header className="options-studio-head">
        <div className="options-studio-head__copy">
          <h2>{i18n.t("options.translation.translationStyle.readingControlStudio.title")}</h2>
          <p>{i18n.t("options.translation.translationStyle.readingControlStudio.subtitle")}</p>
        </div>
        <div className="options-studio-head__actions">
          <span className="options-studio-pill" data-active={rc.enabled || undefined}>
            <span className="options-studio-pill__dot" aria-hidden="true" />
            {i18n.t("options.translation.translationStyle.readingControl")}
          </span>
          <Switch
            checked={rc.enabled}
            onCheckedChange={(enabled) => updateReadingControl({ enabled })}
            aria-label={i18n.t("options.translation.translationStyle.readingControl")}
          />
        </div>
      </header>

      <div className="floating-studio__body">
        <div className="floating-studio__stage">
          <div className="floating-studio__stage-bar">
            <span className="floating-studio__mode-tag">
              {isBilingual
                ? i18n.t("popup.readingMode.bilingual")
                : i18n.t("popup.readingMode.translationOnly")}
            </span>
            {rc.enabled && (
              <div className="floating-studio__state-toggle" role="group">
                <button
                  type="button"
                  data-active={previewCollapsed || undefined}
                  onClick={() => setPreviewCollapsed(true)}
                >
                  {i18n.t("options.translation.translationStyle.readingControlStudio.collapsed")}
                </button>
                <button
                  type="button"
                  data-active={!previewCollapsed || undefined}
                  onClick={() => setPreviewCollapsed(false)}
                >
                  {i18n.t("options.translation.translationStyle.readingControlStudio.expanded")}
                </button>
              </div>
            )}
          </div>

          <article className="floating-studio__excerpt">
            <h4>Notes on Quiet Reading Interfaces</h4>
            {isBilingual && (
              <p className="floating-studio__source">
                Good reading tools step back when you focus, yet stay within reach whenever you need
                to switch modes or verify an original phrase.
              </p>
            )}
            <p
              className="floating-studio__translated"
              style={{
                color,
                fontFamily: FONT_STACK_MAP[fontFamily],
              }}
            >
              优秀的阅读工具会在你专注时退居幕后，又在需要切换模式或核对原文时触手可及。
            </p>
          </article>

          <div className="floating-studio__widget-anchor">
            {rc.enabled ? (
              previewCollapsed ? (
                <div
                  className="studio-float-collapsed"
                  data-size={rc.size}
                  style={{ opacity: rc.opacity / 100 }}
                >
                  <button
                    type="button"
                    className="studio-float-collapsed__btn"
                    onClick={() => setPreviewCollapsed(false)}
                    title={i18n.t("translationHub.expandCard")}
                    aria-label={i18n.t("translationHub.expandCard")}
                  >
                    <span className="studio-float-collapsed__emblem">
                      <ReadingControlEmblem style={rc.iconStyle} mascotSrc={MASCOT_SRC} />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="studio-float-collapsed__close"
                    onClick={() => updateReadingControl({ enabled: false })}
                    aria-label={i18n.t("options.translation.translationStyle.readingControl")}
                  >
                    <Icon icon="tabler:x" className="size-2.5" strokeWidth={2.5} />
                  </button>
                </div>
              ) : (
                <div
                  className="studio-float-panel"
                  data-size={rc.size}
                  style={{ opacity: rc.opacity / 100 }}
                >
                  <div className="studio-float-panel__header">
                    <span className="studio-float-panel__emblem">
                      <ReadingControlEmblem style={rc.iconStyle} mascotSrc={MASCOT_SRC} />
                    </span>
                    <div className="studio-float-panel__copy">
                      <strong>{i18n.t("popup.readingMode.title")}</strong>
                      <small>{i18n.t("popup.readingMode.status.completed")} · 100%</small>
                    </div>
                    <div className="studio-float-panel__actions">
                      <button
                        type="button"
                        className="studio-float-panel__icon-btn"
                        onClick={() => setPreviewCollapsed(true)}
                        aria-label={i18n.t("translationHub.collapseCard")}
                        title={i18n.t("translationHub.collapseCard")}
                      >
                        <Icon icon="tabler:chevron-up" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        className="studio-float-panel__icon-btn studio-float-panel__icon-btn--close"
                        onClick={() => updateReadingControl({ enabled: false })}
                        aria-label={i18n.t("options.translation.translationStyle.readingControl")}
                      >
                        <Icon icon="tabler:x" className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="studio-float-panel__modes" role="group">
                    <span
                      className="studio-float-panel__thumb"
                      style={{ transform: `translateX(${activeModeIndex * 100}%)` }}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      className="studio-float-panel__mode-btn"
                      onClick={() => setPreviewCollapsed(true)}
                    >
                      {i18n.t("popup.readingMode.original")}
                    </button>
                    <button
                      type="button"
                      className="studio-float-panel__mode-btn"
                      data-active={isBilingual || undefined}
                      onClick={() => void setTranslateConfig({ mode: "bilingual" })}
                    >
                      {i18n.t("popup.readingMode.bilingual")}
                    </button>
                    <button
                      type="button"
                      className="studio-float-panel__mode-btn"
                      data-active={!isBilingual || undefined}
                      onClick={() => void setTranslateConfig({ mode: "translationOnly" })}
                    >
                      {i18n.t("popup.readingMode.translationOnly")}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="floating-studio__off-card">
                <Icon icon="tabler:eye-off" className="size-4 opacity-60" />
                <span>
                  {i18n.t("options.translation.translationStyle.readingControlStudio.hiddenNotice")}
                </span>
                <button
                  type="button"
                  className="floating-studio__reopen-btn"
                  onClick={() => updateReadingControl({ enabled: true })}
                >
                  {i18n.t("options.translation.translationStyle.readingControlStudio.reopen")}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="floating-studio__inspector" data-disabled={!rc.enabled || undefined}>
          <div className="floating-studio__group">
            <span className="floating-studio__label">
              {i18n.t("options.translation.translationStyle.readingControlStudio.size")}
            </span>
            <div className="floating-studio__size-grid" role="radiogroup">
              {READING_CONTROL_SIZES.map((size) => {
                const selected = rc.size === size
                return (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className="floating-studio__size-btn"
                    data-size-option={size}
                    data-selected={selected || undefined}
                    onClick={() => updateReadingControl({ size, enabled: true })}
                  >
                    <span className="floating-studio__size-dot" aria-hidden="true" />
                    <span>{i18n.t(SIZE_LABEL_KEYS[size])}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="floating-studio__group">
            <span className="floating-studio__label">
              {i18n.t("options.translation.translationStyle.readingControlStudio.iconStyle")}
            </span>
            <div className="floating-studio__emblem-grid" role="radiogroup">
              {READING_CONTROL_ICON_STYLES.map((style) => {
                const selected = rc.iconStyle === style
                return (
                  <button
                    key={style}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className="floating-studio__emblem-card"
                    data-selected={selected || undefined}
                    onClick={() => updateReadingControl({ iconStyle: style, enabled: true })}
                  >
                    <span className="floating-studio__emblem-preview">
                      <ReadingControlEmblem style={style} mascotSrc={MASCOT_SRC} />
                    </span>
                    <span className="floating-studio__emblem-name">
                      {i18n.t(ICON_LABEL_KEYS[style])}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="floating-studio__group">
            <div className="floating-studio__label-row">
              <label htmlFor="floating-control-opacity" className="floating-studio__label">
                {i18n.t("options.translation.translationStyle.readingControlStudio.opacity")}
              </label>
              <span className="floating-studio__value">{rc.opacity}%</span>
            </div>
            <input
              id="floating-control-opacity"
              type="range"
              min={50}
              max={100}
              step={2}
              value={rc.opacity}
              className="floating-studio__slider"
              onChange={(event) => {
                const nextOpacity = Number(event.target.value)
                updateReadingControl({ opacity: nextOpacity, enabled: true })
              }}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
