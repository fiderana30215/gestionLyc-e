const pad = (n) => String(n).padStart(2, '0');

/** Douze mois 'AAAA-MM' à partir du mois de rentrée. */
export function moisDeLAgenda(params) {
  const debut = Number(params.annee_scolaire.slice(0, 4));
  return Array.from({ length: 12 }, (_, i) => {
    const index = params.mois_debut - 1 + i;
    return `${debut + Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
  });
}

/** Jours d'un mois, précédés de cases vides pour commencer un lundi. */
export function joursDuMois(mois) {
  const [a, m] = mois.split('-').map(Number);
  const decalage = (new Date(a, m - 1, 1).getDay() + 6) % 7;
  const nombre = new Date(a, m, 0).getDate();
  return [
    ...Array(decalage).fill(null),
    ...Array.from({ length: nombre }, (_, i) => `${mois}-${pad(i + 1)}`),
  ];
}

export const evenementsDuJour = (evenements, jour) => evenements
  .filter((e) => e.date_debut <= jour && e.date_fin >= jour)
  // Les événements courts priment sur les longues périodes (un férié pendant les vacances).
  .sort((a, b) => (a.date_fin.localeCompare(a.date_debut) === 0 ? 0 : 1) - (b.date_fin.localeCompare(b.date_debut) === 0 ? 0 : 1));
