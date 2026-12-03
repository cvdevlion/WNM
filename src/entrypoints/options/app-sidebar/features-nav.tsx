import { Icon } from "@/components/ui/icon"
import { Link, useLocation } from "react-router"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/base-ui/sidebar"
import { i18n } from "@/utils/i18n"

export function FeaturesNav() {
  const { pathname } = useLocation()

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{i18n.t("options.sidebar.features")}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link to="/" />}
              isActive={pathname === "/"}
              tooltip={i18n.t("options.home.navTitle")}
            >
              <Icon icon="tabler:home" />
              <span>{i18n.t("options.home.navTitle")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link to="/page-translation" />}
              isActive={pathname.startsWith("/page-translation")}
              tooltip={i18n.t("options.translation.title")}
            >
              <Icon icon="ri:translate" />
              <span>{i18n.t("options.translation.title")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link to="/selection-toolbar" />}
              isActive={pathname.startsWith("/selection-toolbar")}
              tooltip={i18n.t("options.selectionToolbar.title")}
            >
              <Icon icon="tabler:select" />
              <span>{i18n.t("options.selectionToolbar.title")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link to="/input-translation" />}
              isActive={pathname.startsWith("/input-translation")}
              tooltip={i18n.t("options.inputTranslation.title")}
            >
              <Icon icon="tabler:cursor-text" />
              <span>{i18n.t("options.inputTranslation.title")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
