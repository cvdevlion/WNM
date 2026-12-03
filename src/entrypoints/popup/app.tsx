import { useTheme } from "@/components/providers/theme-provider"
import { Icon } from "@/components/ui/icon"
import { APP_NAME } from "@/utils/constants/app"
import { i18n } from "@/utils/i18n"
import { openOptionsPage } from "@/utils/navigation"
import { version } from "../../../package.json"
import { AlwaysTranslate } from "./components/always-translate"
import { FloatingControlToggle } from "./components/floating-control-toggle"
import LanguageOptionsSelector from "./components/language-options-selector"
import Hotkey from "./components/node-translation-hotkey-selector"
import ProvidersField from "./components/providers-field"
import ReadingModeControl from "./components/reading-mode-control"
import { SiteControlToggle } from "./components/site-control-toggle"

function App() {
  const { theme, setThemeMode } = useTheme()
  const isDark = theme === "dark"

  const toggleTheme = () => {
    setThemeMode(isDark ? "light" : "dark")
  }

  return (
    <div className="popup-shell">
      <header className="popup-header">
        <div className="brand-lockup">
          <div className="brand-mark">
            <img src="/icon/48.png" alt="" />
          </div>
          <div>
            <div className="brand-title-row">
              <span className="brand-name">{APP_NAME}</span>
              <span className="brand-signal" aria-hidden="true">
                WEB / TRANSLATE
              </span>
            </div>
            <p className="brand-tagline">{i18n.t("popup.tagline")}</p>
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="header-icon-button"
            aria-label={
              isDark
                ? i18n.t("options.preference.appearanceAndLanguage.theme.light")
                : i18n.t("options.preference.appearanceAndLanguage.theme.dark")
            }
            title={
              isDark
                ? i18n.t("options.preference.appearanceAndLanguage.theme.light")
                : i18n.t("options.preference.appearanceAndLanguage.theme.dark")
            }
            onClick={toggleTheme}
          >
            <Icon
              icon={isDark ? "tabler:sun" : "tabler:moon"}
              className="size-[18px]"
              strokeWidth={1.7}
            />
          </button>
          <button
            type="button"
            className="header-icon-button header-settings"
            aria-label={i18n.t("popup.options")}
            title={i18n.t("popup.options")}
            onClick={() => void openOptionsPage()}
          >
            <Icon icon="tabler:settings" className="size-[18px]" strokeWidth={1.7} />
          </button>
        </div>
      </header>

      <main className="popup-main">
        <div className="popup-primary-stack">
          <LanguageOptionsSelector />
          <ReadingModeControl />
          <ProvidersField />
        </div>

        <details className="advanced-panel">
          <summary>
            <span className="advanced-panel-label">
              <Icon icon="tabler:adjustments" className="size-4" strokeWidth={1.7} />
              {i18n.t("popup.pageRules")}
            </span>
            <Icon icon="tabler:chevron-down" className="advanced-panel-chevron size-4" />
          </summary>
          <div className="secondary-controls">
            <FloatingControlToggle />
            <SiteControlToggle />
            <AlwaysTranslate />
            <Hotkey />
          </div>
        </details>
      </main>

      <footer className="popup-footer">
        <button
          type="button"
          className="footer-options"
          onClick={() => {
            void openOptionsPage()
          }}
        >
          <Icon icon="tabler:settings" className="size-4" strokeWidth={1.6} />
          <span className="text-[12px] font-medium">{i18n.t("popup.options")}</span>
        </button>
        <span className="popup-version">v{version}</span>
      </footer>
    </div>
  )
}

export default App
