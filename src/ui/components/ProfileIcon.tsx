/** Simple pictograms for the travel modes: recognised at a glance, before reading the label. */
import type { ReactElement } from "react";
const PATHS: Record<string, ReactElement> = {
  // a person walking
  quotidien: (
    <>
      <circle cx="13.5" cy="3.5" r="2" />
      <path d="M12.5 7 10 13.5l3.5 3L14 22M12.5 7l2.5 4.5 3.5 1.5M10 13.5 7.5 17 5 22M12.5 7 8.5 8.5 6.5 12" />
    </>
  ),
  // a wheelchair user
  fauteuil: (
    <>
      <circle cx="10" cy="3.8" r="1.9" />
      <path d="M10 7v6h6l2 6M10 10h5" />
      <path d="M7.5 10.5a5.5 5.5 0 1 0 7.8 6.6" />
    </>
  ),
  // a person with a walking stick
  "mobilite-reduite": (
    <>
      <circle cx="10" cy="3.5" r="2" />
      <path d="M10 7v7.5L7.5 22M10 14.5l3 7.5M10 9l4.5 3.5M14.5 12.5 16 22" />
    </>
  ),
  // a bench: room to rest
  "effort-limite": (
    <>
      <path d="M3 11h18M4 15h16M6 15v5M18 15v5M5 11V7.5M19 11V7.5M5 8h14" />
    </>
  ),
  // a pushchair
  poussette: (
    <>
      <path d="M12 3.5a7.5 7.5 0 0 0-7.5 7.5H12Z" />
      <path d="M4.5 11h13a6.5 5.5 0 0 1-13 0M17.5 11l1.5-5.5h2" />
      <circle cx="8" cy="20" r="1.6" />
      <circle cx="15" cy="20" r="1.6" />
    </>
  ),
  // a walker leaning forward, with speed lines
  presse: (
    <>
      <circle cx="15" cy="3.5" r="2" />
      <path d="M14 7.2 11 13l3.2 3L13.5 22M14 7.2l2.6 4.3 3.4.8M11 13l-2.8 3.4L5.5 21M14 7.2 9.8 8.6 8 12" />
      <path d="M2.5 9.5h3M2 13h2.5" />
    </>
  ),
  // a tree and a breeze
  "prendre-air": (
    <>
      <path d="M9 21v-6M9 15c-3.3 0-5-2-5-4.6C4 7.3 6.3 5 9 5s5 2.3 5 5.4C14 13 12.3 15 9 15Z" />
      <path d="M16 8.5h3.5a1.8 1.8 0 1 0-1.8-1.8M16 12h5.5M17 15.5h2.6a1.6 1.6 0 1 1-1.6 1.6" />
    </>
  ),
  // a compass: finding your way through the city
  decouverte: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8Z" />
    </>
  ),
  // sliders: your own settings
  personnalise: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
};

export function ProfileIcon({ id, size = 28 }: { id: string; size?: number }) {
  return (
    <svg
      className="profile-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[id] ?? PATHS.personnalise}
    </svg>
  );
}
