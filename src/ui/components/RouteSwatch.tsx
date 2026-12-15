import type { RouteRole } from '../../core/router';

/**
 * Each route has a colour and a line pattern, so routes stay apart without relying on colour.
 * Colours are CSS custom properties: they change with the light and dark themes.
 */
export const ROUTE_COLOURS: Record<RouteRole, string> = {
  best: 'var(--route-best)',
  fastest: 'var(--route-fast)',
  alternative: 'var(--route-alt)',
};

/** The colour a CSS variable resolves to now, for the map (WebGL cannot read CSS variables). */
export function resolveColour(value: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value);
  if (!m) return value;
  return getComputedStyle(document.documentElement).getPropertyValue(m[1]!).trim() || '#176443';
}

export type LinePattern = 'solid' | 'dash' | 'dot';

export const ROUTE_PATTERN: Record<RouteRole, LinePattern> = {
  best: 'solid',
  fastest: 'dash',
  alternative: 'dot',
};

const DASH: Record<LinePattern, string | undefined> = { solid: undefined, dash: '7 5', dot: '0.1 6' };

/** A short sample of the route's line on the map, for cards and the legend. */
export function RouteSwatch({ role, width = 34, pattern }: { role: RouteRole; width?: number; pattern?: LinePattern }) {
  const p = pattern ?? ROUTE_PATTERN[role];
  return (
    <svg className="route-swatch" width={width} height="10" viewBox={`0 0 ${width} 10`} aria-hidden="true" focusable="false">
      <line
        x1="3"
        x2={width - 3}
        y1="5"
        y2="5"
        stroke={ROUTE_COLOURS[role]}
        strokeWidth={p === 'dot' ? 4.5 : 4}
        strokeLinecap="round"
        strokeDasharray={DASH[p]}
      />
    </svg>
  );
}
