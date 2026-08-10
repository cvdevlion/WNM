import { useId, type ReactNode } from "react"
import { cn } from "@/utils/styles/utils"

export interface ConfigSectionProps {
  id?: string
  title: ReactNode
  children: ReactNode
  className?: string
  contentClassName?: string
  titleClassName?: string
}

export function ConfigSection({
  id,
  title,
  children,
  className,
  contentClassName,
  titleClassName,
}: ConfigSectionProps) {
  const generatedId = useId()
  const titleId = `${generatedId}-title`

  return (
    <section id={id} className={cn("options-section w-full", className)} aria-labelledby={titleId}>
      <h2
        id={titleId}
        className={cn(
          "options-section-title mb-4 border-b pb-3 text-base font-medium text-foreground",
          titleClassName,
        )}
      >
        {title}
      </h2>
      <div className={cn("flex w-full flex-col gap-6", contentClassName)}>{children}</div>
    </section>
  )
}
