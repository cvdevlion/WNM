import { IconSearch } from "@tabler/icons-react"
import { useSetAtom } from "jotai"
import { Kbd } from "@/components/ui/base-ui/kbd"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/base-ui/sidebar"
import { APP_NAME } from "@/utils/constants/app"
import { i18n } from "@/utils/i18n"
import { getCommandPaletteShortcutHint } from "@/utils/os"
import { version } from "../../../../package.json"
import { commandPaletteOpenAtom } from "../command-palette/atoms"
import { CollapseToggle } from "./collapse-toggle"
import { FeaturesNav } from "./features-nav"
import { SettingsNav } from "./settings-nav"

export function AppSidebar() {
  const setCommandPaletteOpen = useSetAtom(commandPaletteOpenAtom)
  const commandPaletteShortcutHint = getCommandPaletteShortcutHint()

  return (
    <Sidebar collapsible="icon" className="wang-options-sidebar">
      <a className="options-skip-link" href="#settings-main">
        {i18n.t("options.skipToContent")}
      </a>
      <SidebarHeader className="options-sidebar-header transition-[padding] group-data-[state=expanded]:px-4 group-data-[state=expanded]:pt-4">
        <div className="options-brand-lockup group-data-[state=collapsed]:hidden">
          <span className="options-brand-mark">
            <img src="/icon/48.png" alt="" />
          </span>
          <span>
            <strong>{APP_NAME}</strong>
            <small>{i18n.t("options.home.sidebarTagline")}</small>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="options-search group-data-[state=collapsed]:justify-center"
          aria-label={i18n.t("options.commandPalette.placeholder")}
        >
          <IconSearch
            className="size-4 shrink-0 text-muted-foreground group-data-[state=collapsed]:-mx-px"
            aria-hidden="true"
          />
          <span className="options-search-label group-data-[state=collapsed]:hidden">
            {i18n.t("options.commandPalette.placeholder")}
          </span>
          <span className="ml-auto group-data-[state=collapsed]:hidden">
            <Kbd>{commandPaletteShortcutHint}</Kbd>
          </span>
        </button>
      </SidebarHeader>
      <SidebarContent className="transition-[padding] group-data-[state=expanded]:px-2">
        <FeaturesNav />
        <SettingsNav />
      </SidebarContent>
      <SidebarFooter className="options-sidebar-footer group-data-[state=collapsed]:hidden">
        <span className="options-sidebar-signature">© {APP_NAME}</span>
        <span>v{version}</span>
      </SidebarFooter>
      <CollapseToggle />
    </Sidebar>
  )
}
