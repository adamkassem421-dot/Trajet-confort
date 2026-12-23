/**
 * The mark: a walk drawn as one blue line, from a hollow start ring to a red arrival pin, with no
 * plate around it (« Plan de ville », R-003). The same drawing is the favicon and the launch screen.
 * Fixed colours: the mark reads the same in the light and the dark theme.
 */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg className="wordmark__mark" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path className="logo-path" d="M10 31c0-6 5-7 10-9s9-5 9-12" fill="none" stroke="#1d5cf2" strokeWidth="4" strokeLinecap="round" />
      <circle cx="10" cy="31" r="4.5" fill="#fff" stroke="#172033" strokeWidth="3" />
      <g className="logo-end">
        <circle cx="29" cy="9" r="5.5" fill="#d23a2c" />
        <circle cx="29" cy="9" r="2" fill="#fff" />
      </g>
    </svg>
  );
}
