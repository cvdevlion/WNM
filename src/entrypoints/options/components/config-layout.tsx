import { useId, type ReactNode } from "react"
import { cn } from "@/utils/styles/utils"

export interface ConfigLayoutProps {
  title: ReactNode
  description: ReactNode
  children: ReactNode
  className?: string
}

export function ConfigLayout({ title, description, children, className }: ConfigLayoutProps) {
  const titleId = useId()
  const descriptionId = useId()

  return (
    <div
      className={cn("options-config-layout flex w-full flex-col gap-8", className)}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <header className="options-page-header space-y-3">
        <h1 id={titleId} className="text-2xl font-medium text-foreground">
          {title}
        </h1>
        <p id={descriptionId} className="text-base text-muted-foreground">
          {description}
        </p>
      </header>
      {children}
    </div>
  )
}
