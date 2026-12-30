import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { ReliefPoint } from '../../core/summary';
import { fmtDist, fmtPct, plural } from '../../core/summary';

/** Colour by steepness of the section, in the direction of travel. */
export function gradeColour(g: number): string {
  const a = Math.abs(g);
  if (a < 2) return '#b5d0c4';
  if (a < 5) return '#5f9a88';
  if (a < 8) return '#c27a12';
  return '#8f2d1f';
}

const BANDS = [
  { label: 'moins de 2 %', colour: '#b5d0c4' },
  { label: '2 à 5 %', colour: '#5f9a88' },
  { label: '5 à 8 %', colour: '#c27a12' },
  { label: 'plus de 8 %', colour: '#8f2d1f' },
];

function describe(p: ReliefPoint): string {
  const z = Math.round(p.z);
  const level = z === 0 ? 'au niveau du départ' : `${z > 0 ? '+' : '−'}${Math.abs(z)} m par rapport au départ`;
  const g = Math.abs(p.grade);
  const how = g < 1 ? '' : p.source === 'measured' ? ' (mesurée)' : p.source === 'short' ? ' (estimée sur un passage court, à vérifier)' : ' (estimée)';
  const slope = g < 1 ? 'plat' : `${p.grade > 0 ? 'montée' : 'descente'} à ${fmtPct(g)}${how}`;
  const extra = p.stairs ? ', marches' : p.verify && p.source !== 'short' ? ', passage à vérifier' : '';
  return `À ${fmtDist(p.d)} : ${level}, ${slope}${extra}`;
}

/**
 * The shape of the walk: relative elevation along the route, each section coloured by its
 * steepest documented gradient, with stairs and "à vérifier" points marked. On the chosen route
 * it can be explored with a finger, a mouse or the arrow keys, and the place shows on the map.
 */
export function Relief({
  points,
  climb,
  descent,
  compact = false,
  onInspect,
}: {
  points: ReliefPoint[];
  climb: number;
  descent: number;
  compact?: boolean;
  /** share of the route's length being looked at, or null when the person stops */
  onInspect?: (fraction: number | null) => void;
}) {
  const [at, setAt] = useState<number | null>(null);
  // a new calculation brings new points: start the exploration again
  useEffect(() => setAt(null), [points]);
  if (points.length < 2) return null;
  const W = 600;
  const H = compact ? 64 : 120;
  const pad = 6;
  const total = points.at(-1)!.d || 1;
  const zs = points.map((p) => p.z);
  const zMin = Math.min(...zs);
  const zMax = Math.max(...zs);
  // keep flat walks visibly flat: at least 30 m of vertical range on the axis
  const range = Math.max(30, zMax - zMin);
  const base = zMin - (range - (zMax - zMin)) / 2;
  const x = (d: number) => pad + ((W - 2 * pad) * d) / total;
  const y = (z: number) => H - pad - ((H - 2 * pad - 16) * (z - base)) / range;
  const stairs = points.filter((p) => p.stairs);
  const verify = points.filter((p) => p.verify && !p.stairs);
  const label = `Profil du trajet : ${Math.round(climb)} m de montée et ${Math.round(descent)} m de descente sur ${fmtDist(total)}${stairs.length ? `, ${plural(stairs.length, 'passage')} avec marches` : ''}.`;
  const interactive = !compact && !!onInspect;

  function show(i: number | null) {
    if (i === at) return;
    setAt(i);
    onInspect?.(i === null ? null : points[i]!.d / total);
  }
  function nearest(d: number): number {
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i]!.d - d) < Math.abs(points[best]!.d - d)) best = i;
    return best;
  }
  function onPointer(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const share = (e.clientX - box.left) / box.width;
    const d = ((share * W - pad) / (W - 2 * pad)) * total;
    show(nearest(Math.min(total, Math.max(0, d))));
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = Math.max(1, Math.round(points.length / 30));
    const big = step * 5;
    const cur = at ?? 0;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(points.length - 1, at === null ? 0 : cur + step);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, cur - step);
    else if (e.key === 'PageUp') next = Math.min(points.length - 1, cur + big);
    else if (e.key === 'PageDown') next = Math.max(0, cur - big);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = points.length - 1;
    else if (e.key === 'Escape') {
      show(null);
      return;
    }
    if (next === null) return;
    e.preventDefault();
    show(next);
  }

  const cursor = at !== null ? points[at]! : null;
  const chart = (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role={interactive ? undefined : 'img'}
      aria-label={interactive ? undefined : label}
      aria-hidden={interactive || undefined}
      onPointerMove={interactive ? onPointer : undefined}
      onPointerDown={interactive ? onPointer : undefined}
      onPointerLeave={interactive ? (e) => e.pointerType !== 'touch' && show(null) : undefined}
    >
      <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="#c3ccc5" />
      {points.slice(1).map((p, i) => {
        const a = points[i]!;
        return (
          <path
            key={i}
            d={`M${x(a.d)} ${H - pad} L${x(a.d)} ${y(a.z)} L${x(p.d)} ${y(p.z)} L${x(p.d)} ${H - pad} Z`}
            fill={gradeColour(p.grade)}
          />
        );
      })}
      <polyline points={points.map((p) => `${x(p.d)},${y(p.z)}`).join(' ')} fill="none" stroke="#13201c" strokeWidth="1.75" strokeLinejoin="round" />
      {stairs.map((p, i) => (
        <g key={`s${i}`} transform={`translate(${x(p.d)} ${y(p.z) - 10})`}>
          <path d="M-6 4h4v-4h4v-4h4" fill="none" stroke="#13201c" strokeWidth="2" />
        </g>
      ))}
      {verify.map((p, i) => (
        <g key={`v${i}`}>
          <circle cx={x(p.d)} cy={y(p.z) - 9} r="6.5" fill="#9a5b00" />
          <text x={x(p.d)} y={y(p.z) - 5.4} fontSize="10.5" fontWeight="700" textAnchor="middle" fill="#fff">
            !
          </text>
        </g>
      ))}
      {cursor && (
        <g className="relief__cursor">
          <line x1={x(cursor.d)} x2={x(cursor.d)} y1={pad} y2={H - pad} stroke="#13201c" strokeWidth="1.5" strokeDasharray="3 3" />
          <circle cx={x(cursor.d)} cy={y(cursor.z)} r="6" fill="#f2c230" stroke="#13201c" strokeWidth="2" />
        </g>
      )}
    </svg>
  );

  return (
    <figure className={`relief${compact ? ' relief--compact' : ''}`}>
      {interactive ? (
        <div
          className="relief__probe"
          role="slider"
          tabIndex={0}
          aria-label={`${label} Explorer le relief`}
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={cursor ? Math.round(cursor.d) : 0}
          aria-valuetext={cursor ? describe(cursor) : 'Départ. Flèches gauche et droite pour avancer le long du trajet.'}
          onKeyDown={onKey}
          onBlur={() => show(null)}
        >
          {chart}
        </div>
      ) : (
        chart
      )}
      {interactive && (
        <p className="relief__readout" aria-hidden="true">
          {cursor ? describe(cursor) : 'Glissez sur le relief, ou utilisez les flèches, pour voir chaque passage sur la carte.'}
        </p>
      )}
      {!compact && (
        <ul className="relief__legend" aria-hidden="true">
          {BANDS.map((b) => (
            <li key={b.label}>
              <i style={{ background: b.colour }} />
              {b.label}
            </li>
          ))}
          <li>⌐ marches</li>
          <li>! à vérifier</li>
        </ul>
      )}
    </figure>
  );
}
