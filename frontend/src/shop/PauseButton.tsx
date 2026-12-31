/** Kendiliğinden hareket eden içeriği durdurur/sürdürür (WCAG 2.2.2). */
export function PauseButton({
  paused,
  onToggle,
  what,
}: {
  paused: boolean
  onToggle: () => void
  what: string
}) {
  return (
    <button
      type="button"
      className="ui-pausebtn"
      aria-label={paused ? `Kayan ${what} başlat` : `Kayan ${what} durdur`}
      onClick={onToggle}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        {paused ? <path d="M5 3l8 5-8 5z" /> : <path d="M4 3h3v10H4zM9 3h3v10H9z" />}
      </svg>
    </button>
  )
}
