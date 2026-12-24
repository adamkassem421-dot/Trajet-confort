/** Local persistence on this device. Every read survives blocked or full storage. */
const PREFIX = 'ttc:';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Removes everything this site stored on the device, this tab's copies included. */
export function clearAll(): void {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* nothing stored */
  }
  // the tab's own copies too: last trip, guidance step, welcome draft (verifier, R-004 tour 3)
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* nothing stored */
  }
}

/** The welcome choice is offered once per visit (this tab's session) to a returning guest. */
const WELCOMED = PREFIX + 'welcomed';
export function welcomedThisVisit(): boolean {
  try {
    return sessionStorage.getItem(WELCOMED) === '1';
  } catch {
    return true; // storage blocked: never trap the person on the welcome page
  }
}
export function markWelcomed(): void {
  try {
    sessionStorage.setItem(WELCOMED, '1');
  } catch {
    /* private mode */
  }
}
