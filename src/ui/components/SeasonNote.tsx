import { seasonAt, type Season } from '../../core/season';
import { useStore } from '../store';

/** What the season changes, in one sentence; spring and autumn change nothing. */
export const SEASON_WORDS: Partial<Record<Season, string>> = {
  winter: 'Hiver : nous ne cherchons plus l’ombre des arbres, et par grand froid le trajet le plus court passe devant.',
  summer: 'Été : quand il fait plus de 25 °C ressentis, les rues ombragées passent devant.',
};

/**
 * The season assumption, said where the person plans a trip, with one button to turn it off or on
 * again. Nothing is hidden: when it is off, the note says so.
 */
export function SeasonNote({ when = new Date() }: { when?: Date }) {
  const { personal, setPersonal } = useStore();
  const words = SEASON_WORDS[seasonAt(when)];
  if (!words) return null;
  const on = personal.seasonal !== false;
  return (
    <div className="moment season-note" role="group" aria-label="Saison">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {seasonAt(when) === 'winter' ? (
          <path d="M12 2v20M4.9 6.5l14.2 11M19.1 6.5 4.9 17.5M9 4l3 2 3-2M9 20l3-2 3 2" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        )}
      </svg>
      <div>
        <p>{on ? words : 'Vos trajets ne tiennent pas compte de la saison.'}</p>
        <button type="button" className="link-btn" onClick={() => setPersonal({ ...personal, seasonal: !on })}>
          {on ? 'Ne pas tenir compte de la saison' : 'Tenir compte de la saison'}
        </button>
      </div>
    </div>
  );
}
