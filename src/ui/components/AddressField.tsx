import {
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { engine } from "../../services/engine";
import { searchPlaces, type Place } from "../../services/geocode";
import { useStore } from "../store";

interface Props {
  label: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  invalid?: boolean;
  allowMyPosition?: boolean;
  /** lets the form settle typed text and move focus here */
  handle?: Ref<AddressHandle>;
  /** id of the form error that concerns this field */
  errorId?: string;
  /** called on every keystroke, e.g. to clear a form error once the person corrects it */
  onType?: () => void;
}

export interface AddressHandle {
  /** The chosen place; if only text was typed, the first suggestion for it (null if none). */
  commit(): Promise<Place | null>;
  focus(): void;
  /** the text in the field, chosen or not */
  typed(): string;
}

/** Address service first; streets and stops of the loaded network when it cannot be reached. */
async function findPlaces(
  text: string,
  bbox: [number, number, number, number],
  signal?: AbortSignal,
): Promise<{ places: Place[]; offline: boolean }> {
  try {
    if (navigator.onLine === false) throw new Error("offline");
    return { places: await searchPlaces(text, bbox, signal), offline: false };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    const local = await engine.search(text);
    return {
      places: local.map((p) => ({
        label: p.label,
        detail: p.context,
        position: p.position,
        kind: p.context === "Rue" ? "street" : "place",
      })),
      offline: true,
    };
  }
}

/** Accessible combobox (ARIA 1.2 pattern): type 3 characters, choose with arrows + Enter. */
export function AddressField({
  label,
  value,
  onChange,
  onType,
  invalid,
  allowMyPosition,
  handle,
  errorId,
}: Props) {
  const { network } = useStore();
  const id = useId();
  const [text, setText] = useState(value?.label ?? "");
  const [options, setOptions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [message, setMessage] = useState("");
  const timer = useRef<number>(0);
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  /** the suggestions and the text they were found for */
  const optionsRef = useRef<{ query: string; places: Place[] }>({
    query: "",
    places: [],
  });
  const textRef = useRef(text);
  textRef.current = text;

  // follow a place set elsewhere (swap, reroute) but never erase what is being typed
  const typing = useRef(false);
  useEffect(() => {
    if (value) setText(value.label);
    else if (!typing.current) setText("");
    typing.current = false;
  }, [value]);

  const bbox = network?.area.bbox ?? [4.768, 45.707, 4.921, 45.809];

  function onInput(v: string) {
    setText(v);
    onType?.();
    if (value) {
      typing.current = true;
      onChange(null);
    }
    window.clearTimeout(timer.current);
    if (v.trim().length < 3) {
      setOptions([]);
      setOpen(false);
      setMessage(v.trim().length > 0 ? "Tapez au moins 3 caractères." : "");
      return;
    }
    timer.current = window.setTimeout(async () => {
      abort.current?.abort();
      abort.current = new AbortController();
      try {
        const { places: res, offline } = await findPlaces(
          v,
          bbox as [number, number, number, number],
          abort.current.signal,
        );
        optionsRef.current = { query: v.trim(), places: res };
        setOptions(res);
        setOpen(true);
        setActive(-1);
        const found = res.length
          ? `${res.length} proposition${res.length > 1 ? "s" : ""}.`
          : "Aucun lieu trouvé. Essayez avec le nom de la rue ou de la ville.";
        setMessage(
          offline
            ? `Hors connexion : rues et arrêts seulement. ${found}`
            : found,
        );
      } catch (e) {
        if ((e as Error).name !== "AbortError")
          setMessage(
            "La recherche d’adresse ne répond pas. Réessayez dans un instant.",
          );
      }
    }, 350);
  }

  useImperativeHandle(handle, () => ({
    focus: () => input.current?.focus(),
    typed: () => textRef.current.trim(),
    async commit() {
      if (value) return value;
      const t = textRef.current.trim();
      if (t.length < 3) return null;
      window.clearTimeout(timer.current);
      abort.current?.abort();
      // suggestions only count if they were found for exactly this text
      let first =
        optionsRef.current.query === t
          ? optionsRef.current.places[0]
          : undefined;
      if (!first) {
        try {
          first = (
            await findPlaces(t, bbox as [number, number, number, number])
          ).places[0];
        } catch {
          return null;
        }
      }
      if (!first) return null;
      choose(first);
      return first;
    },
  }));

  function choose(p: Place) {
    // a search still waiting must not reopen the list over the chosen place
    window.clearTimeout(timer.current);
    abort.current?.abort();
    onChange(p);
    setText(p.label);
    setOpen(false);
    setMessage(
      p.outside
        ? `Choisi : ${p.label}. Ce lieu est hors de la zone couverte (Lyon et Villeurbanne) : le trajet à pied ne pourra pas y être calculé.`
        : `Choisi : ${p.label}.`,
    );
  }

  function useMyPosition() {
    if (!navigator.geolocation) {
      setMessage("La localisation n’est pas disponible sur cet appareil.");
      return;
    }
    setMessage("Localisation en cours…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p: Place = {
          label: "Ma position",
          detail: `précision ${Math.round(pos.coords.accuracy)} m`,
          position: [pos.coords.longitude, pos.coords.latitude],
          kind: "my-position",
        };
        const [w, s, e, n] = bbox;
        p.outside =
          p.position[0] < w ||
          p.position[0] > e ||
          p.position[1] < s ||
          p.position[1] > n;
        choose(p);
      },
      () =>
        setMessage("Localisation refusée ou impossible. Tapez une adresse."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || options.length === 0) {
      if (e.key === "ArrowDown" && options.length) setOpen(true);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
    } else if (e.key === "Enter") {
      if (active < 0 && optionsRef.current.query !== text.trim()) return; // list is from older text: let the form decide
      e.preventDefault();
      choose(options[active >= 0 ? active : 0]!);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="field">
      <label htmlFor={`${id}-input`}>{label}</label>
      <div className="field-row">
        <div className="combo">
          <input
            ref={input}
            id={`${id}-input`}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={
              open && options.length > 0 ? `${id}-list` : undefined
            }
            aria-activedescendant={
              open && active >= 0 ? `${id}-opt-${active}` : undefined
            }
            aria-invalid={invalid || undefined}
            aria-describedby={
              invalid && errorId ? `${id}-msg ${errorId}` : `${id}-msg`
            }
            value={text}
            onChange={(e) => onInput(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => window.setTimeout(() => setOpen(false), 150)}
            placeholder="Adresse, lieu, arrêt…"
          />
          {open && options.length > 0 && (
            <ul
              id={`${id}-list`}
              role="listbox"
              className="combo__list"
              aria-label={label}
            >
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
                  <small>
                    {o.detail}
                    {o.outside ? ", hors zone couverte" : ""}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="field-foot">
        <p id={`${id}-msg`} className="hint" aria-live="polite">
          {message}
        </p>
        {allowMyPosition && (
          <button type="button" className="link-btn" onClick={useMyPosition}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
            Utiliser ma position
          </button>
        )}
      </div>
    </div>
  );
}
