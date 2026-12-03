// Constantes partagées entre le processus principal et l'interface.
export const NIVEAUX = [
  { code: '6e', libelle: 'Sixième', cycle: 'college' },
  { code: '5e', libelle: 'Cinquième', cycle: 'college' },
  { code: '4e', libelle: 'Quatrième', cycle: 'college' },
  { code: '3e', libelle: 'Troisième', cycle: 'college' },
  { code: '2nde', libelle: 'Seconde', cycle: 'lycee' },
  { code: '1ere', libelle: 'Première', cycle: 'lycee' },
  { code: 'Tle', libelle: 'Terminale', cycle: 'lycee' },
];

export const CYCLES = { college: 'Collège', lycee: 'Lycée' };
export const cycleDe = (niveau) => NIVEAUX.find((n) => n.code === niveau)?.cycle ?? 'college';

export const AUTEUR = 'HL Fiderana';

export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

export const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];

export const MOIS_COURTS = [
  'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
];
/** « 2026-10 » -> « oct. » */
export const moisCourt = (cle) => MOIS_COURTS[Number(cle.slice(5)) - 1];

export const MODES_PAIEMENT = ['Espèces', 'Virement', 'Chèque', 'Mobile Money'];

export const TYPES_EVENEMENT = {
  rentree: { libelle: 'Rentrée', couleur: '#2457a6' },
  examen: { libelle: 'Examen', couleur: '#c2412d' },
  vacances: { libelle: 'Vacances', couleur: '#2e7d5b' },
  ferie: { libelle: 'Jour férié', couleur: '#8a4f9e' },
  reunion: { libelle: 'Réunion', couleur: '#b7791f' },
  conseil: { libelle: 'Conseil de classe', couleur: '#0f7c8c' },
  activite: { libelle: 'Activité', couleur: '#d6568b' },
  autre: { libelle: 'Autre', couleur: '#5b6b73' },
};

export const TYPES_PUBLICATION = ['Annonce', 'Nouvelle', 'Note de service', 'Circulaire', 'Convocation'];
export const PUBLICS = ['Tous', 'Élèves', 'Professeurs', 'Parents', 'Collège', 'Lycée'];

const pad = (n) => String(n).padStart(2, '0');

export function aujourdHui(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Liste des mois 'AAAA-MM' d'une année scolaire « 2026-2027 ». */
export function moisScolaires(annee, moisDebut = 9, nombre = 10) {
  const debut = Number(String(annee).slice(0, 4));
  return Array.from({ length: nombre }, (_, i) => {
    const index = moisDebut - 1 + i;
    return `${debut + Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
  });
}

export function libelleMois(cle) {
  if (cle === 'inscription') return 'Droit d’inscription';
  const [annee, mois] = cle.split('-').map(Number);
  const nom = MOIS[mois - 1];
  return `${nom.charAt(0).toUpperCase()}${nom.slice(1)} ${annee}`;
}
