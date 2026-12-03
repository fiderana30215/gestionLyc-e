import { MOIS, JOURS } from '../../electron/shared/constants.js';

const nombres = new Intl.NumberFormat('fr-FR');

export const nombre = (n) => nombres.format(n ?? 0);
export const argent = (n, monnaie) => `${nombre(n)} ${monnaie}`;

export const dateCourte = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

export function dateLongue(iso, { jour = false } = {}) {
  if (!iso) return '';
  const [a, m, j] = iso.split('-').map(Number);
  const texte = `${j === 1 ? '1er' : j} ${MOIS[m - 1]} ${a}`;
  if (!jour) return texte;
  const index = (new Date(a, m - 1, j).getDay() + 6) % 7;
  return `${[...JOURS, 'Dimanche'][index]} ${texte}`;
}

export const periode = (debut, fin) => (debut === fin
  ? dateLongue(debut)
  : `du ${dateLongue(debut)} au ${dateLongue(fin)}`);

export const nomComplet = (p) => [p.nom, p.prenom].filter(Boolean).join(' ');

export const comparable = (texte) => String(texte ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export const contient = (recherche, ...champs) => comparable(champs.join(' ')).includes(comparable(recherche.trim()));

const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix',
  'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

function sousCent(n, final) {
  if (n < 20) return UNITES[n];
  if (n >= 80) {
    if (n === 80) return final ? 'quatre-vingts' : 'quatre-vingt';
    return `quatre-vingt-${UNITES[n - 80]}`;
  }
  if (n >= 60) {
    const reste = n - 60;
    if (reste === 0) return 'soixante';
    if (reste === 1) return 'soixante et un';
    if (reste === 11) return 'soixante et onze';
    return `soixante-${UNITES[reste]}`;
  }
  const d = DIZAINES[Math.floor(n / 10)];
  const u = n % 10;
  if (!u) return d;
  return u === 1 ? `${d} et un` : `${d}-${UNITES[u]}`;
}

function sousMille(n, final) {
  const c = Math.floor(n / 100);
  const r = n % 100;
  if (!c) return sousCent(r, final);
  let tete = c === 1 ? 'cent' : `${UNITES[c]} cent`;
  if (c > 1 && !r && final) tete += 's';
  return r ? `${tete} ${sousCent(r, final)}` : tete;
}

/** Montant entier écrit en toutes lettres, pour les reçus et fiches de paie. */
export function enLettres(valeur) {
  let n = Math.floor(Math.abs(valeur));
  if (n === 0) return 'zéro';
  const morceaux = [];
  for (const [taille, nom] of [[1e9, 'milliard'], [1e6, 'million']]) {
    const q = Math.floor(n / taille);
    if (q) morceaux.push(`${sousMille(q, true)} ${nom}${q > 1 ? 's' : ''}`);
    n %= taille;
  }
  const milliers = Math.floor(n / 1000);
  if (milliers) morceaux.push(milliers === 1 ? 'mille' : `${sousMille(milliers, false)} mille`);
  n %= 1000;
  if (n) morceaux.push(sousMille(n, true));
  return morceaux.join(' ');
}
