import type { ReadingControlIconStyle } from "@/types/config/translate"

interface ReadingControlEmblemProps {
  style: ReadingControlIconStyle
  mascotSrc: string
  className?: string
}

/**
 * Shared emblem graphic for the floating reading control (both live Shadow DOM
 * on webpages and the interactive customizer preview inside Options).
 * Uses self-contained inline SVGs so it stays crisp at every size with zero
 * external asset fetches.
 */
export function ReadingControlEmblem({
  style,
  mascotSrc,
  className,
}: ReadingControlEmblemProps) {
  if (style === "seal") {
    return (
      <span
        className={className}
        data-emblem="seal"
        aria-hidden="true"
        style={{
          display: "grid",
          placeItems: "center",
          width: "100%",
          height: "100%",
          borderRadius: "inherit",
          background: "linear-gradient(145deg, #cf6247 0%, #ad4630 100%)",
          color: "#fff8ee",
          boxShadow: "inset 0 0 0 1.5px rgb(255 248 238 / 38%)",
          fontFamily: 'Georgia, "Songti SC", "STSong", serif',
          fontWeight: 700,
          lineHeight: 1,
          letterSpacing: 0,
        }}
      >
        <svg viewBox="0 0 32 32" width="76%" height="76%" fill="none">
          <rect
            x="2.5"
            y="2.5"
            width="27"
            height="27"
            rx="6"
            stroke="currentColor"
            strokeOpacity="0.48"
            strokeWidth="1.2"
          />
          <text
            x="16"
            y="21.2"
            textAnchor="middle"
            fill="currentColor"
            fontSize="15.5"
            fontWeight="700"
            fontFamily='Georgia, "Songti SC", "STSong", serif'
          >
            译
          </text>
        </svg>
      </span>
    )
  }

  if (style === "orb") {
    return (
      <span
        className={className}
        data-emblem="orb"
        aria-hidden="true"
        style={{
          display: "grid",
          placeItems: "center",
          width: "100%",
          height: "100%",
          borderRadius: "inherit",
          background: "linear-gradient(145deg, #1b5652 0%, #103230 100%)",
          color: "#f2ca78",
          boxShadow: "inset 0 0 0 1px rgb(242 202 120 / 34%)",
        }}
      >
        <svg viewBox="0 0 32 32" width="74%" height="74%" fill="none">
          <circle cx="13" cy="16" r="7.5" stroke="#9ad4c7" strokeWidth="1.7" />
          <circle cx="19" cy="16" r="7.5" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="16" cy="16" r="2.2" fill="#fffaf0" />
        </svg>
      </span>
    )
  }

  if (style === "minimal") {
    return (
      <span
        className={className}
        data-emblem="minimal"
        aria-hidden="true"
        style={{
          display: "grid",
          placeItems: "center",
          width: "100%",
          height: "100%",
          borderRadius: "inherit",
          background: "linear-gradient(150deg, rgb(255 250 242 / 94%) 0%, rgb(241 233 218 / 94%) 100%)",
          color: "#1a3b39",
          boxShadow: "inset 0 0 0 1px rgb(26 59 57 / 18%)",
        }}
      >
        <svg viewBox="0 0 32 32" width="74%" height="74%" fill="none">
          <text
            x="16"
            y="21.5"
            textAnchor="middle"
            fill="currentColor"
            fontSize="16"
            fontWeight="700"
            fontFamily='Georgia, "Songti SC", "STSong", serif'
          >
            文
          </text>
        </svg>
      </span>
    )
  }

  return (
    <span
      className={className}
      data-emblem="mascot"
      aria-hidden="true"
      style={{
        display: "grid",
        placeItems: "center",
        width: "100%",
        height: "100%",
        borderRadius: "inherit",
        background: "#fffaf0",
        boxShadow: "inset 0 0 0 1px rgb(23 63 60 / 12%)",
        overflow: "hidden",
      }}
    >
      <img
        src={mascotSrc}
        alt=""
        draggable={false}
        style={{ width: "82%", height: "82%", objectFit: "contain", display: "block" }}
      />
    </span>
  )
}
