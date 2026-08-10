// @vitest-environment jsdom

import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ConfigItem } from "../config-item"
import { ConfigLayout } from "../config-layout"
import { ConfigSection } from "../config-section"

describe("options configuration semantics", () => {
  it("associates the page title and description with the layout", () => {
    render(
      <ConfigLayout title="网页翻译" description="设置网页翻译方式">
        <div>内容</div>
      </ConfigLayout>,
    )

    const layout = screen.getByText("内容").parentElement
    expect(layout).toHaveAttribute("aria-labelledby", screen.getByRole("heading").id)
    expect(layout).toHaveAttribute("aria-describedby", screen.getByText("设置网页翻译方式").id)
  })

  it("gives setting groups accessible names and descriptions", () => {
    render(
      <ConfigItem title="翻译模式" description="选择译文的显示方式">
        <button type="button">切换</button>
      </ConfigItem>,
    )

    expect(screen.getByRole("group", { name: "翻译模式" })).toHaveAccessibleDescription(
      "选择译文的显示方式",
    )
  })

  it("associates each section with its heading", () => {
    render(
      <ConfigSection title="基础设置">
        <div>内容</div>
      </ConfigSection>,
    )

    expect(screen.getByRole("region", { name: "基础设置" })).toBeInTheDocument()
  })
})
