import { PersonGlyph } from '../components/PersonGlyph';
import { useEffect, useState } from 'react';
import { effectiveProfile, type Identity, type Personal } from '../../core/profiles';
import { stricterThanAsked } from '../needsWords';
import { accountsAvailable } from '../../services/community';
import { clearAll } from '../../services/storage';
import { NeedsFields } from '../components/NeedsFields';
import { ProfileIcon } from '../components/ProfileIcon';
import { BASEMAPS } from '../components/basemaps';
import { AVATAR_NAMES, AVATARS } from '../avatars';
import { useStore, type BasemapChoice, type TextScale } from '../store';
import type { ThemeChoice } from '../theme';

const SCALES: [TextScale, string][] = [
  [1, 'Normale'],
  [1.25, 'Grande'],
  [1.5, 'Très grande'],
  [2, 'Double'],
];
const PACE_STEPS: Personal['pace'][] = ['slow', 'usual', 'fast'];
const PACE_WORDS: Record<string, string> = { slow: 'Tranquille : je prends mon temps', usual: 'Moyen : comme la plupart des gens', fast: 'Rapide : je suis souvent pressé' };

const THEMES: [ThemeChoice, string][] = [
  ['light', 'Clair'],
  ['dark', 'Sombre'],
  ['auto', 'Automatique (comme mon appareil)'],
];

/** Mon profil (R-003, UX-019): who I am and how I move. App settings live in Paramètres. */
export function ProfilePage() {
  const s = useStore();
  return (
    <div className="page space">
      <h1>Mon profil</h1>
      <p className="lead">Tout reste sur cet appareil. Rien n’est obligatoire : le site fonctionne sans aucun de ces réglages.</p>
      <nav className="space__toc" aria-label="Dans cette page">
        <a href="#/profil" onClick={jump('identite')}>Identité</a>
        <a href="#/profil" onClick={jump('besoins')}>Rythme et besoins</a>
        <a href="#/profil" onClick={jump('modes')}>Mes modes</a>
        <a href="#/profil" onClick={jump('lieux')}>Lieux et historique</a>
        <a href="#/profil" onClick={jump('compte')}>Compte</a>
      </nav>
      <IdentitySection />
      <NeedsSection />
      <ModesSection />
      <PlacesSection />
      <AccountSection />
      <p className="hint">
        <a href="#/bienvenue">Refaire les premières questions</a>
      </p>
    </div>
  );
}

/** Paramètres (R-003, UX-018, UX-019): how the site looks and behaves on this device. */
export function SettingsPage() {
  return (
    <div className="page space">
      <h1>Paramètres</h1>
      <p className="lead">Ces réglages changent l’affichage du site sur cet appareil, jamais le calcul des trajets.</p>
      <LanguageSection />
      <DisplaySection />
      <DataSection />
    </div>
  );
}

function LanguageSection() {
  return (
    <section className="space__section" aria-labelledby="langue">
      <h2 id="langue" tabIndex={-1}>
        Langue et position
      </h2>
      <div>
        <div className="field">
          <label htmlFor="set-lang">Langue</label>
          <select id="set-lang" value="fr" onChange={() => undefined} aria-describedby="set-lang-hint">
            <option value="fr">Français</option>
          </select>
          <p id="set-lang-hint" className="hint">
            D’autres langues viendront plus tard.
          </p>
        </div>
        <div className="field">
          <p className="field__label" id="set-pos">
            Position
          </p>
          <p className="hint" aria-labelledby="set-pos">
            Demandée seulement quand vous touchez « Utiliser ma position » ou pendant le guidage. Elle sert au calcul sur cet appareil et n’est jamais enregistrée ni envoyée. Zone couverte : Lyon et Villeurbanne.
          </p>
        </div>
      </div>
    </section>
  );
}

function AccountSection() {
  return (
    <section className="space__section" aria-labelledby="compte">
      <h2 id="compte" tabIndex={-1}>
        Compte
      </h2>
      <p>
        {accountsAvailable
          ? 'Un compte facultatif garde votre profil sur plusieurs appareils et partage vos signalements.'
          : 'Sans compte, tout reste sur cet appareil. Un compte servira à retrouver votre profil sur un autre appareil et à partager vos signalements.'}
      </p>
      <a className="btn btn--quiet" href="#/compte">
        {accountsAvailable ? 'Se connecter ou gérer mon compte' : 'Créer un compte'}
      </a>
    </section>
  );
}

/** In-page links without touching the hash router. */
function jump(id: string) {
  return (e: React.MouseEvent) => {
    e.preventDefault();
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el?.focus({ preventScroll: true });
  };
}

function IdentitySection() {
  const { identity, setIdentity, notify } = useStore();
  const [draft, setDraft] = useState<Identity>(identity);
  useEffect(() => setDraft(identity), [identity]);
  const initial = draft.name.trim().charAt(0).toUpperCase() || <PersonGlyph />;
  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = { ...draft, name: draft.name.trim().slice(0, 40), lastName: draft.lastName.trim().slice(0, 60), city: draft.city.trim().slice(0, 60) };
    notify(setIdentity(clean) ? 'Identité enregistrée sur cet appareil.' : 'Identité appliquée, mais le stockage de cet appareil est plein ou désactivé.');
  }
  return (
    <section className="space__section" aria-labelledby="identite" >
      <h2 id="identite" tabIndex={-1}>
        Identité
      </h2>
      <p className="hint">Facultatif. Votre prénom sert seulement à vous saluer : il ne change jamais le calcul des trajets.</p>
      <form onSubmit={submit}>
        <div className="field-row">
          <div className="field">
            <label htmlFor="id-name">Prénom ou pseudo</label>
            <input id="id-name" type="text" autoComplete="given-name" maxLength={40} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="id-last">Nom (facultatif)</label>
            <input id="id-last" type="text" autoComplete="family-name" maxLength={60} value={draft.lastName} onChange={(e) => setDraft({ ...draft, lastName: e.target.value })} />
          </div>
        </div>
        <fieldset>
          <legend>Avatar</legend>
          <div className="avatars">
            {AVATARS.map(([id, colour]) => (
              <label className="avatar-choice" key={id}>
                <input type="radio" name="avatar" checked={(draft.avatar || 'bleu') === id} onChange={() => setDraft({ ...draft, avatar: id })} />
                <span style={{ background: colour }} aria-hidden="true">
                  {initial}
                </span>
                <span className="visually-hidden">{AVATAR_NAMES[id]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field-row">
          <div className="field">
            <label htmlFor="id-city">Ville (facultatif)</label>
            <input id="id-city" type="text" autoComplete="address-level2" maxLength={60} value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} />
          </div>
        </div>
        <button type="submit" className="btn">
          Enregistrer mon identité
        </button>
      </form>
    </section>
  );
}

function DisplaySection() {
  const { theme, setTheme, textScale, setTextScale, mapStyle, setMapStyle } = useStore();
  return (
    <section className="space__section" aria-labelledby="affichage">
      <h2 id="affichage" tabIndex={-1}>
        Affichage
      </h2>
      <fieldset>
        <legend>Thème</legend>
        <div className="choices">
          {THEMES.map(([v, l]) => (
            <label className="choice" key={v}>
              <input type="radio" name="theme" checked={theme === v} onChange={() => setTheme(v)} />
              <span>{l}</span>
            </label>
          ))}
        </div>
        <p className="hint">Le thème ne change que l’affichage. La nuit dans le calcul dépend de l’heure réelle du coucher du soleil.</p>
      </fieldset>
      <fieldset>
        <legend>Taille du texte</legend>
        <div className="choices">
          {SCALES.map(([v, l]) => (
            <label className="choice" key={v}>
              <input type="radio" name="text-scale" checked={textScale === v} onChange={() => setTextScale(v)} />
              <span>{l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Fond de carte</legend>
        <div className="choices">
          {([['auto', 'Automatique']] as [BasemapChoice, string][]).concat(BASEMAPS.map((b) => [b.id, b.label])).map(([v, l]) => (
            <label className="choice" key={v}>
              <input type="radio" name="basemap-pref" checked={mapStyle === v} onChange={() => setMapStyle(v)} />
              <span>{l}</span>
            </label>
          ))}
        </div>
        <p className="hint">Automatique : la carte de nuit en thème sombre et pour un trajet après le coucher du soleil.</p>
      </fieldset>
    </section>
  );
}

function ModesSection() {
  const { profiles, shownModes, setShownModes, activeProfile, setActiveProfileId } = useStore();
  const toggle = (id: string, on: boolean) => {
    const next = on ? [...shownModes, id] : shownModes.filter((x) => x !== id);
    if (next.length > 0) setShownModes(profiles.map((p) => p.id).filter((x) => next.includes(x)));
  };
  return (
    <section className="space__section" aria-labelledby="modes">
      <h2 id="modes" tabIndex={-1}>
        Mes modes de déplacement
      </h2>
      <p className="hint">Un mode règle ce qui compte pour un type de sortie. Choisissez ceux qui apparaissent dans le formulaire.</p>
      <ul className="mode-list">
        {profiles.map((p) => (
          <li key={p.id} className="mode-row" data-active={p.id === activeProfile.id || undefined}>
            <ProfileIcon id={p.id} size={26} />
            <div className="mode-row__text">
              <p className="mode-row__name">
                {p.label}
                {p.id === activeProfile.id && <span className="chip chip--on">Mode actuel</span>}
              </p>
              <p className="hint">{p.description}</p>
            </div>
            <div className="mode-row__actions">
              <label className="check check--compact">
                <input type="checkbox" checked={shownModes.includes(p.id)} onChange={(e) => toggle(p.id, e.target.checked)} disabled={shownModes.length === 1 && shownModes.includes(p.id)} />
                <span>Afficher</span>
              </label>
              {p.id !== activeProfile.id && (
                <button type="button" className="btn btn--quiet btn--small" onClick={() => setActiveProfileId(p.id)} aria-label={`Utiliser le mode ${p.label}`}>
                  Utiliser
                </button>
              )}
              <a className="btn btn--quiet btn--small" href={`#/modes/${p.id}`} aria-label={`Régler le mode ${p.label}`}>
                Régler
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function NeedsSection() {
  const { personal, setPersonal, notify, activeProfile } = useStore();
  const [draft, setDraft] = useState<Personal>(personal);
  // a typed limit looser than the current mode's is said, never shown as if it applied (PERS-009)
  const stricter = stricterThanAsked(draft, effectiveProfile(activeProfile, draft).constraints);
  useEffect(() => setDraft(personal), [personal]);
  const changed = JSON.stringify(draft) !== JSON.stringify(personal);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    notify(setPersonal(draft) ? 'Vos besoins sont enregistrés. Ils s’appliquent à tous vos trajets.' : 'Besoins appliqués, mais le stockage de cet appareil est plein ou désactivé.');
  }
  return (
    <section className="space__section" aria-labelledby="besoins">
      <h2 id="besoins" tabIndex={-1}>
        Rythme et besoins
      </h2>
      <form onSubmit={submit}>
        <div className="field pace">
          <label htmlFor="pace-slider">Mon rythme habituel</label>
          <input
            id="pace-slider"
            type="range"
            min={0}
            max={2}
            step={1}
            value={PACE_STEPS.indexOf(draft.pace === 'varies' ? 'usual' : draft.pace)}
            aria-valuetext={PACE_WORDS[draft.pace === 'varies' ? 'usual' : draft.pace]}
            onChange={(e) => setDraft({ ...draft, pace: PACE_STEPS[Number(e.target.value)]! })}
            aria-describedby="pace-hint"
          />
          <div className="pace__ends" aria-hidden="true">
            <span>Je prends mon temps</span>
            <span>Souvent pressé</span>
          </div>
          <p className="pace__value" aria-hidden="true">
            {PACE_WORDS[draft.pace === 'varies' ? 'usual' : draft.pace]}
          </p>
          <p id="pace-hint" className="hint">
            Ajuste les durées de tous les modes.
          </p>
        </div>
        <h3>Besoins permanents</h3>
        <p className="hint">Ces besoins deviennent des contraintes strictes, appliquées à tous vos trajets quel que soit le mode. Ils ne changent qu’ici, quand vous enregistrez.</p>
        <NeedsFields value={draft} onChange={setDraft} />
        {stricter && (
          <p className="hint">
            En mode « {activeProfile.label} », le mode choisi en ce moment, le calcul applique {stricter} : quand deux réglages diffèrent, le plus prudent l’emporte.
          </p>
        )}
        <div className="ask__actions">
          <button type="submit" className="btn" disabled={!changed} aria-describedby={changed ? undefined : 'needs-unchanged'}>
            Enregistrer mes besoins
          </button>
          {!changed && (
            <p className="hint" id="needs-unchanged">
              Rien à enregistrer : modifiez un besoin d’abord.
            </p>
          )}
          {changed && (
            <button type="button" className="btn btn--quiet" onClick={() => setDraft(personal)}>
              Annuler les changements
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

function PlacesSection() {
  const { places, setPlaces, keepHistory, setKeepHistory, recents, clearRecents } = useStore();
  return (
    <section className="space__section" aria-labelledby="lieux">
      <h2 id="lieux" tabIndex={-1}>
        Lieux et historique
      </h2>
      {places.length === 0 ? (
        <p className="hint">Aucun lieu enregistré. Après une recherche, « Garder cette destination » l’ajoute ici.</p>
      ) : (
        <ul className="place-list">
          {places.map((p) => (
            <li key={p.id}>
              <label htmlFor={`place-${p.id}`} className="visually-hidden">
                Nom du lieu {p.place.label}
              </label>
              <input id={`place-${p.id}`} type="text" maxLength={40} value={p.name} onChange={(e) => setPlaces(places.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))} />
              <span className="hint">{p.place.label}</span>
              <button type="button" className="btn btn--quiet btn--small" onClick={() => setPlaces(places.filter((x) => x.id !== p.id))} aria-label={`Supprimer ${p.name}`}>
                Supprimer
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="check">
        <input type="checkbox" checked={keepHistory} onChange={(e) => setKeepHistory(e.target.checked)} />
        <span>Garder mes 8 derniers trajets sur cet appareil</span>
      </label>
      <p className="hint">Désactivé par défaut. Le désactiver efface l’historique.</p>
      {keepHistory && recents.length > 0 && (
        <>
          <ul className="report-list">
            {recents.map((r) => (
              <li key={r.at}>
                {r.from.label} → {r.to.label}
                <span className="hint">
                  , le {new Date(r.at).toLocaleDateString('fr-FR')}
                  {r.end === 'arrived' ? ', arrivée détectée' : r.end === 'ended' ? ', terminé avant l’arrivée' : r.end === 'abandoned' ? ', interrompu' : ''}
                </span>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn--quiet btn--small" onClick={clearRecents}>
            Effacer l’historique
          </button>
        </>
      )}
    </section>
  );
}

function DataSection() {
  const { notify } = useStore();
  const [confirm, setConfirm] = useState(false);
  function exportData() {
    const data: Record<string, unknown> = {};
    try {
      for (const k of Object.keys(localStorage).filter((x) => x.startsWith('ttc:'))) data[k.slice(4)] = JSON.parse(localStorage.getItem(k) ?? 'null');
    } catch {
      /* nothing readable */
    }
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), site: 'Ton Trajet Confort', data }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ton-trajet-confort-mes-donnees.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    notify('Vos données sont téléchargées dans un fichier.');
  }
  function clear() {
    if (!confirm) return setConfirm(true);
    clearAll();
    notify('Les données de cet appareil sont effacées.');
    window.setTimeout(() => location.reload(), 800);
  }
  return (
    <section className="space__section" aria-labelledby="donnees">
      <h2 id="donnees" tabIndex={-1}>
        Mes données
      </h2>
      <p>Aucune mesure d’audience, aucun cookie, aucun traceur. Votre position sert au calcul, sur votre appareil. Les adresses tapées sont envoyées au service de recherche d’adresses de l’IGN.</p>
      <div className="ask__actions">
        <button type="button" className="btn btn--quiet" onClick={exportData}>
          Télécharger mes données
        </button>
        <button type="button" className="btn btn--quiet btn--danger" onClick={clear}>
          {confirm ? 'Confirmer : tout effacer de cet appareil' : 'Effacer mes données de cet appareil'}
        </button>
      </div>
      {confirm && <p className="hint">Identité, modes, besoins, lieux, historique, avis et signalements seront supprimés de cet appareil.</p>}
    </section>
  );
}
