import { seasonAt, type Season } from '../../core/season';
import { useStore } from '../store';

/**
 * What the season changes, in one sentence, worded as the calculation works: a weight, never a
 * promise that one kind of street "comes first" (R-004, persona chaleur PH-1, auditeur I).
 * Spring and autumn change nothing.
 */
export const SEASON_WORDS: Partial<Record<Season, string>> = {
  winter: 'Hiver : l’ombre des arbres ne compte plus, et par grand froid (5 °C ressentis ou moins) la durée pèse davantage.',
  summer: 'Été : quand il fait 25 °C ressentis ou plus, de jour, l’ombre des arbres pèse davantage dans le choix du trajet.',
};

/**
 * Seasons where the button changes the calculation. In summer the shade rule follows the
 * temperature, not the season, so a "ignore the season" button would change nothing (auditeur N2):
 * it is not offered.
 */
export const SEASON_TOGGLES: Partial<Record<Season, boolean>> = { winter: true };

/**
 * The season assumption, said where the person plans a trip, with one button to turn it off or on
 * again. Nothing is hidden: when it is off, the note says so.
 */
export function SeasonNote({ when = new Date() }: { when?: Date }) {
  const { personal, setPersonal } = useStore();
  const season = seasonAt(when);
  const words = SEASON_WORDS[season];
  if (!words) return null;
  const canToggle = !!SEASON_TOGGLES[season];
  const on = personal.seasonal !== false || !canToggle;
  return (
    <div className="moment season-note" role="group" aria-label="Saison">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {season === 'winter' ? (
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
        {canToggle && (
          <button type="button" className="link-btn" onClick={() => setPersonal({ ...personal, seasonal: !on })}>
            {on ? 'Ne pas tenir compte de la saison' : 'Tenir compte de la saison'}
          </button>
        )}
      </div>
    </div>
  );
}
