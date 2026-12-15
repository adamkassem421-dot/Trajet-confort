/**
 * The mark: a walk drawn as one curve, from a hollow start ring to a lime end point,
 * on a botanical green plate. The same drawing is the favicon and the launch screen.
 * Fixed colours: the mark looks the same in the light and the dark theme.
 */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg className="wordmark__mark" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="11" fill="#176443" />
      <path className="logo-path" d="M11 29c0-7 6-7.5 9-11.5S22 10 29 10.5" fill="none" stroke="#fff9ef" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="11" cy="29" r="3.6" fill="#176443" stroke="#fff9ef" strokeWidth="2.6" />
      <circle className="logo-end" cx="29" cy="10.5" r="4.4" fill="#c5f36d" />
    </svg>
  );
}
