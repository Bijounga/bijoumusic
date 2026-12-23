/** The little open/closed arrow beside anything that folds. Drawn rather than typed: the
 *  text arrows came out as barely visible dots in most of the themes' fonts. */
function Chevron({ open }: { open: boolean }): React.JSX.Element {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 10 10"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: 'block', transform: open ? 'rotate(90deg)' : undefined, transition: 'transform var(--duration-fast) var(--ease-standard)' }}
      aria-hidden="true"
    >
      <path d="M3.5 2 6.5 5 3.5 8" />
    </svg>
  )
}

export default Chevron
