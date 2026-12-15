import type { ReliefPoint } from '../../core/summary';
import { fmtDist, plural } from '../../core/summary';

/** Colour by steepness of the section, in the direction of travel. */
export function gradeColour(g: number): string {
  const a = Math.abs(g);
  if (a < 2) return '#9fc9cf';
  if (a < 5) return '#0e6e7e';
  if (a < 8) return '#c27a12';
  return '#8f2d1f';
}

const BANDS = [
  { label: 'moins de 2 %', colour: '#9fc9cf' },
  { label: '2 à 5 %', colour: '#0e6e7e' },
  { label: '5 à 8 %', colour: '#c27a12' },
  { label: 'plus de 8 %', colour: '#8f2d1f' },
];

/**
 * The shape of the walk: relative elevation along the route, each section coloured by its
 * steepest documented gradient, with stairs and "à vérifier" points marked.
 */
export function Relief({ points, climb, descent, compact = false }: { points: ReliefPoint[]; climb: number; descent: number; compact?: boolean }) {
  if (points.length < 2) return null;
  const W = 600;
  const H = compact ? 70 : 110;
  const pad = 6;
  const total = points.at(-1)!.d || 1;
  const zs = points.map((p) => p.z);
  const zMin = Math.min(...zs);
  const zMax = Math.max(...zs);
  // keep flat walks visibly flat: at least 30 m of vertical range on the axis
  const range = Math.max(30, zMax - zMin);
  const base = zMin - (range - (zMax - zMin)) / 2;
  const x = (d: number) => pad + ((W - 2 * pad) * d) / total;
  const y = (z: number) => H - pad - ((H - 2 * pad - 14) * (z - base)) / range;
  const stairs = points.filter((p) => p.stairs);
  const verify = points.filter((p) => p.verify && !p.stairs);
  const label = `Profil du trajet : ${Math.round(climb)} m de montée et ${Math.round(descent)} m de descente sur ${fmtDist(total)}${stairs.length ? `, ${plural(stairs.length, 'passage')} avec marches` : ''}.`;

  return (
    <figure className="relief">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="#ccd6d9" />
        {points.slice(1).map((p, i) => {
          const a = points[i]!;
          return (
            <path
              key={i}
              d={`M${x(a.d)} ${H - pad} L${x(a.d)} ${y(a.z)} L${x(p.d)} ${y(p.z)} L${x(p.d)} ${H - pad} Z`}
              fill={gradeColour(p.grade)}
              opacity={0.9}
            />
          );
        })}
        <polyline points={points.map((p) => `${x(p.d)},${y(p.z)}`).join(' ')} fill="none" stroke="#17242c" strokeWidth="1.5" />
        {stairs.map((p, i) => (
          <g key={`s${i}`} transform={`translate(${x(p.d)} ${y(p.z) - 10})`}>
            <path d="M-6 4h4v-4h4v-4h4" fill="none" stroke="#17242c" strokeWidth="2" />
          </g>
        ))}
        {verify.map((p, i) => (
          <g key={`v${i}`}>
            <circle cx={x(p.d)} cy={y(p.z) - 9} r="6" fill="#8f5400" />
            <text x={x(p.d)} y={y(p.z) - 5.5} fontSize="10" fontWeight="700" textAnchor="middle" fill="#fff">
              !
            </text>
          </g>
        ))}
      </svg>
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
