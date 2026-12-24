/**
 * Every open dataset the pipeline downloads, with its licence and why we use it.
 * The list is the single source of truth for the "Sources" section of the Méthode page.
 */

export interface Area {
  id: string;
  label: string;
  /** [minLon, minLat, maxLon, maxLat] in WGS84 */
  bbox: [number, number, number, number];
  /** INSEE codes of the communes kept in the network */
  insee: string[];
}

export const AREAS: Record<string, Area> = {
  'lyon-villeurbanne': {
    id: 'lyon-villeurbanne',
    label: 'Lyon et Villeurbanne',
    bbox: [4.768, 45.707, 4.921, 45.809],
    insee: ['69381', '69382', '69383', '69384', '69385', '69386', '69387', '69388', '69389', '69266'],
  },
};

export interface WfsSource {
  id: string;
  label: string;
  producer: string;
  licence: string;
  url: string;
  endpoint: string;
  typeName: string;
  /** Axis order of the BBOX parameter for this server */
  bboxOrder: 'latlon' | 'lonlat';
  purpose: string;
  /** Data that changes daily is refreshed daily by the GitHub Action */
  refresh: 'daily' | 'weekly';
}

const GRAND_LYON = 'https://download.data.grandlyon.com/wfs/grandlyon';

/**
 * OpenStreetMap data read through the Overpass API (ODbL, © contributeurs OpenStreetMap).
 * Used only where no official open dataset exists: street lighting.
 */
export interface OverpassSource {
  id: string;
  label: string;
  producer: string;
  licence: string;
  url: string;
  /** Overpass QL body, {{bbox}} is replaced by the area's south,west,north,east */
  query: string;
  /** lines: ways with their geometry; points: nodes, and ways by their centre */
  shape: 'lines' | 'points';
  purpose: string;
  refresh: 'daily' | 'weekly';
}

export const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';

export const OVERPASS_SOURCES: OverpassSource[] = [
  {
    id: 'osm-eclairage',
    label: 'Éclairage des voies (tag lit)',
    producer: 'Contributeurs OpenStreetMap',
    licence: 'ODbL',
    url: 'https://wiki.openstreetmap.org/wiki/FR:Key:lit',
    query: '[out:json][timeout:180];way["highway"]["lit"]({{bbox}});out tags geom;',
    shape: 'lines',
    purpose: 'Rues et chemins éclairés ou non la nuit, quand des contributeurs l’ont renseigné',
    refresh: 'weekly',
  },
  {
    id: 'osm-sorties',
    label: 'Bars, restaurants et lieux de nuit, avec leurs horaires quand ils sont renseignés',
    producer: 'Contributeurs OpenStreetMap',
    licence: 'ODbL',
    url: 'https://wiki.openstreetmap.org/wiki/FR:Key:opening_hours',
    query:
      '[out:json][timeout:180];(node["amenity"~"^(bar|pub|restaurant|fast_food|nightclub|cafe|biergarten)$"]({{bbox}});way["amenity"~"^(bar|pub|restaurant|fast_food|nightclub|cafe|biergarten)$"]({{bbox}}););out tags center;',
    shape: 'points',
    purpose: 'Rues encore fréquentées le soir et la nuit : lieux ouverts tard (fermeture à 1 h par défaut, arrêté préfectoral du Rhône 2022-02-17-00002)',
    refresh: 'weekly',
  },
];
const IGN = 'https://data.geopf.fr/wfs/ows';

export const SOURCES: WfsSource[] = [
  {
    id: 'bdtopo-troncons',
    label: 'BD TOPO® – tronçons de route',
    producer: 'IGN',
    licence: 'Licence Ouverte 2.0',
    url: 'https://geoservices.ign.fr/bdtopo',
    endpoint: IGN,
    typeName: 'BDTOPO_V3:troncon_de_route',
    bboxOrder: 'latlon',
    purpose: 'Réseau piéton (rues, chemins, escaliers) avec altitude de chaque point',
    refresh: 'weekly',
  },
  {
    id: 'gl-chaussees-trottoirs',
    label: 'Chaussées et trottoirs de la Métropole de Lyon',
    producer: 'Métropole de Lyon',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:pvo_patrimoine_voirie.pvochausseetrottoir',
    bboxOrder: 'latlon',
    purpose: 'Largeur et revêtement des trottoirs, pente maximale, vitesse autorisée',
    refresh: 'weekly',
  },
  {
    id: 'gl-escaliers',
    label: 'PCRS – marches d’escalier',
    producer: 'Métropole de Lyon',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:pub_pcrs.marcheescalierpcrs',
    bboxOrder: 'latlon',
    purpose: 'Repérage des marches sur l’espace public',
    refresh: 'weekly',
  },
  {
    id: 'gl-chantiers',
    label: 'Chantiers perturbants',
    producer: 'Métropole de Lyon',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:pvo_patrimoine_voirie.pvochantierperturbant',
    bboxOrder: 'latlon',
    purpose: 'Travaux en cours et à venir, avec dates',
    refresh: 'daily',
  },
  {
    id: 'gl-bancs',
    label: 'Bancs de la Métropole de Lyon',
    producer: 'Métropole de Lyon',
    licence: 'ODbL',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:adr_voie_lieu.adrbanc_latest',
    bboxOrder: 'latlon',
    purpose: 'Bancs pour se reposer',
    refresh: 'weekly',
  },
  {
    id: 'gl-toilettes',
    label: 'Toilettes publiques de la Métropole de Lyon',
    producer: 'Métropole de Lyon',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:adr_voie_lieu.adrtoilettepublique_latest',
    bboxOrder: 'latlon',
    purpose: 'Toilettes publiques',
    refresh: 'weekly',
  },
  {
    id: 'gl-fontaines',
    label: 'Fontaines d’eau potable',
    producer: 'Métropole de Lyon',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:eau.bornefontaine',
    bboxOrder: 'latlon',
    purpose: 'Points d’eau potable',
    refresh: 'weekly',
  },
  {
    id: 'gl-strate-arboree',
    label: 'Strate arborée des rues',
    producer: 'Métropole de Lyon',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:evg_esp_veg.evgstratarborue_latest',
    bboxOrder: 'latlon',
    purpose: 'Ombre portée par les arbres sur les rues',
    refresh: 'weekly',
  },
  {
    id: 'gl-ilots-chaleur',
    label: 'Îlots de chaleur urbains',
    producer: 'Métropole de Lyon',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:ilots-de-chaleur-urbains',
    bboxOrder: 'latlon',
    purpose: 'Zones plus chaudes l’été',
    refresh: 'weekly',
  },
  {
    id: 'gl-metro-acces',
    label: 'Entrées et sorties des stations de métro TCL',
    producer: 'SYTRAL Mobilités',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'sytral:tcl_sytral.tclstation',
    bboxOrder: 'latlon',
    purpose: 'Accès au métro et ascenseurs des stations',
    refresh: 'weekly',
  },
  {
    id: 'tcl-arrets',
    label: 'Points d’arrêt du réseau TCL',
    producer: 'SYTRAL Mobilités',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'sytral:tcl_sytral.tclarret',
    bboxOrder: 'latlon',
    purpose: 'Arrêts TCL accessibles (PMR, ascenseur, escalator) et lignes desservies',
    refresh: 'daily',
  },
  {
    id: 'tcl-lignes-mf',
    label: 'Tracés des lignes TCL (métro et funiculaire)',
    producer: 'SYTRAL Mobilités',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'sytral:tcl_sytral.tcllignemf_2_0_0',
    bboxOrder: 'latlon',
    purpose: 'Tracé et couleur officielle de chaque ligne, pour dessiner la partie à bord d’un trajet en TCL',
    refresh: 'weekly',
  },
  {
    id: 'tcl-lignes-tram',
    label: 'Tracés des lignes TCL (tramway)',
    producer: 'SYTRAL Mobilités',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'sytral:tcl_sytral.tcllignetram_2_0_0',
    bboxOrder: 'latlon',
    purpose: 'Tracé et couleur officielle de chaque ligne, pour dessiner la partie à bord d’un trajet en TCL',
    refresh: 'weekly',
  },
  {
    id: 'tcl-lignes-bus',
    label: 'Tracés des lignes TCL (bus)',
    producer: 'SYTRAL Mobilités',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'sytral:tcl_sytral.tcllignebus_2_0_0',
    bboxOrder: 'latlon',
    purpose: 'Tracé et couleur officielle de chaque ligne, pour dessiner la partie à bord d’un trajet en TCL',
    refresh: 'weekly',
  },
  {
    id: 'gl-parcs',
    label: 'Parcs et jardins de la Métropole de Lyon',
    producer: 'Métropole de Lyon et communes',
    licence: 'À vérifier (catalogue injoignable lors du contrôle)',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:com_donnees_communales.comparcjardin_1_0_0',
    bboxOrder: 'latlon',
    purpose: 'Passages dans les parcs et jardins publics (mode « Je prends l’air »), horaires quand ils sont publiés',
    refresh: 'weekly',
  },
  {
    id: 'gl-commerces',
    label: 'Linéaires commerciaux du PLU-H (rez-de-chaussée commerçants ou d’activité)',
    producer: 'Métropole de Lyon',
    licence: 'À vérifier (catalogue injoignable lors du contrôle)',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:plu_h_opposable.plucommersurf',
    bboxOrder: 'latlon',
    purpose: 'Rues bordées de commerces, donc fréquentées aux heures d’ouverture (zones du PLU-H, pas les commerces réellement ouverts)',
    refresh: 'weekly',
  },
  {
    id: 'gl-lieux-tourisme',
    label: 'Lieux touristiques (Apidae)',
    producer: 'ONLYLYON Tourisme et Congrès',
    licence: 'À vérifier (catalogue injoignable lors du contrôle)',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'onlylyon-tourisme-et-congres:apd_apidae.apdlieutourisme_latest',
    bboxOrder: 'latlon',
    purpose: 'Patrimoine, musées, points de vue et parcs à découvrir en chemin (mode « Balade découverte »)',
    refresh: 'weekly',
  },
  {
    id: 'gl-itineraires-sda',
    label: 'Itinéraires du Schéma Directeur Accessibilité',
    producer: 'Métropole de Lyon',
    licence: 'Licence Ouverte 2.0',
    url: 'https://data.grandlyon.com',
    endpoint: GRAND_LYON,
    typeName: 'metropole-de-lyon:pvo_patrimoine_voirie.pvoitinerairesda',
    bboxOrder: 'latlon',
    purpose: 'Rues prioritaires de la mise en accessibilité de la voirie',
    refresh: 'weekly',
  },
];
