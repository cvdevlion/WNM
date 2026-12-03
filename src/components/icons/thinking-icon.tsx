import { cn } from "@/utils/styles/utils"

const CIRCLE_PATH =
  "M 12 8 C 14.21 8 16 9.79 16 12 C 16 14.21 14.21 16 12 16 C 9.79 16 8 14.21 8 12 C 8 9.79 9.79 8 12 8 Z"
const INFINITY_PATH =
  "M 12 12 C 14 8.5 19 8.5 19 12 C 19 15.5 14 15.5 12 12 C 10 8.5 5 8.5 5 12 C 5 15.5 10 15.5 12 12 Z"

interface ThinkingIconProps extends React.ComponentProps<"svg"> {
  animated?: boolean
}

export function ThinkingIcon({ animated = true, className, ...props }: ThinkingIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4", animated && "animate-pulse motion-reduce:animate-none", className)}
      {...props}
    >
      <path d={animated ? INFINITY_PATH : CIRCLE_PATH} />
    </svg>
  )
}
