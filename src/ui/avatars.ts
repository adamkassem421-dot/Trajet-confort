/** Avatar = a colour behind the initial; no photo is ever asked for. Fixed colours, white initial (contrast ≥ 4.5:1). */
export const AVATARS: [string, string][] = [
  ['bleu', '#1f4fc4'],
  ['vert', '#176443'],
  ['ardoise', '#3b4a6b'],
  ['terre', '#b84332'],
  ['ocre', '#8a5a00'],
  ['nuit', '#232923'],
];

export function avatarColour(id: string): string {
  return AVATARS.find(([k]) => k === id)?.[1] ?? AVATARS[0]![1];
}

/** How each colour is said to a screen reader. */
export const AVATAR_NAMES: Record<string, string> = { bleu: 'Pastille bleue', vert: 'Pastille verte', ardoise: 'Pastille ardoise', terre: 'Pastille terre cuite', ocre: 'Pastille ocre', nuit: 'Pastille vert nuit' };
