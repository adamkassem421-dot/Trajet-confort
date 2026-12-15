import type { MapStyleId } from '../store';

/** The base maps offered, with what each shows and whose data it is. */
export const BASEMAPS: { id: MapStyleId; label: string; credit: string }[] = [
  { id: 'standard', label: 'Standard', credit: 'OpenFreeMap, © contributeurs OpenStreetMap' },
  { id: 'couleur', label: 'Couleur', credit: 'OpenFreeMap, © contributeurs OpenStreetMap' },
  { id: 'nuit', label: 'Nuit', credit: 'OpenFreeMap, © contributeurs OpenStreetMap' },
  { id: 'aerien', label: 'Vue aérienne', credit: 'IGN Géoplateforme, orthophotographies' },
  { id: 'contraste', label: 'Contraste élevé', credit: 'OpenFreeMap, © contributeurs OpenStreetMap' },
];
