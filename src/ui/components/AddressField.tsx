import { useEffect, useId, useRef, useState } from 'react';
import { searchPlaces, type Place } from '../../services/geocode';
import { useStore } from '../store';

interface Props {
  label: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  invalid?: boolean;
  allowMyPosition?: boolean;
}

/** Accessible combobox (ARIA 1.2 pattern): type 3 characters, choose with arrows + Enter. */
export function AddressField({ label, value, onChange, invalid, allowMyPosition }: Props) {
  const { network } = useStore();
  const id = useId();
  const [text, setText] = useState(value?.label ?? '');
  const [options, setOptions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [message, setMessage] = useState('');
  const timer = useRef<number>(0);
  const abort = useRef<AbortController | null>(null);

  // follow a place set elsewhere (swap, reroute) but never erase what is being typed
  const typing = useRef(false);
  useEffect(() => {
    if (value) setText(value.label);
    else if (!typing.current) setText('');
    typing.current = false;
  }, [value]);

  const bbox = network?.area.bbox ?? [4.768, 45.707, 4.921, 45.809];

  function onInput(v: string) {
    setText(v);
    if (value) {
      typing.current = true;
      onChange(null);
    }
    window.clearTimeout(timer.current);
    if (v.trim().length < 3) {
      setOptions([]);
      setOpen(false);
      setMessage(v.trim().length > 0 ? 'Tapez au moins 3 caractères.' : '');
      return;
    }
    timer.current = window.setTimeout(async () => {
      abort.current?.abort();
      abort.current = new AbortController();
      try {
        const res = await searchPlaces(v, bbox as [number, number, number, number], abort.current.signal);
        setOptions(res);
        setOpen(true);
        setActive(-1);
        setMessage(res.length ? `${res.length} adresse${res.length > 1 ? 's' : ''} proposée${res.length > 1 ? 's' : ''}.` : 'Aucune adresse trouvée à Lyon ou Villeurbanne.');
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setMessage('La recherche d’adresse ne répond pas. Réessayez dans un instant.');
      }
    }, 350);
  }

  function choose(p: Place) {
    onChange(p);
    setText(p.label);
    setOpen(false);
    setMessage(`Choisi : ${p.label}.`);
  }

  function useMyPosition() {
    if (!navigator.geolocation) {
      setMessage('La localisation n’est pas disponible sur cet appareil.');
      return;
    }
    setMessage('Localisation en cours…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p: Place = { label: 'Ma position', detail: `précision ${Math.round(pos.coords.accuracy)} m`, position: [pos.coords.longitude, pos.coords.latitude], kind: 'my-position' };
        const [w, s, e, n] = bbox;
        if (p.position[0] < w || p.position[0] > e || p.position[1] < s || p.position[1] > n) {
          setMessage('Vous semblez être en dehors de Lyon et Villeurbanne.');
          return;
        }
        choose(p);
      },
      () => setMessage('Localisation refusée ou impossible. Tapez une adresse.'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || options.length === 0) {
      if (e.key === 'ArrowDown' && options.length) setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      choose(options[active]!);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="field">
      <label htmlFor={`${id}-input`}>{label}</label>
      <div className="field-row">
        <div className="combo">
          <input
            id={`${id}-input`}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open && options.length > 0 ? `${id}-list` : undefined}
            aria-activedescendant={open && active >= 0 ? `${id}-opt-${active}` : undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={`${id}-msg`}
            value={text}
            onChange={(e) => onInput(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => window.setTimeout(() => setOpen(false), 150)}
            placeholder="Adresse, lieu, arrêt…"
          />
          {open && options.length > 0 && (
            <ul id={`${id}-list`} role="listbox" className="combo__list" aria-label={label}>
              {options.map((o, i) => (
                <li
                  key={`${o.label}-${i}`}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className="combo__option"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(o);
                  }}
                >
                  {o.label}
                  <small>{o.detail}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
        {allowMyPosition && (
          <button type="button" className="btn btn--quiet icon-btn" onClick={useMyPosition} aria-label={`${label} : utiliser ma position`} title="Utiliser ma position">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
          </button>
        )}
      </div>
      <p id={`${id}-msg`} className="hint" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
