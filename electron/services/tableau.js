// Synthèse affichée sur le tableau de bord.
import { all, get } from '../db/database.js';
import { aujourdHui, cycleDe } from '../shared/constants.js';
import { registre } from './finances.js';

export function tableauDeBord(db, { reference = aujourdHui() } = {}) {
  const eleves = all(db, `
    SELECT c.niveau, e.sexe, COUNT(*) AS n FROM eleves e LEFT JOIN classes c ON c.id = e.classe_id
    WHERE e.statut = 'inscrit' GROUP BY c.niveau, e.sexe`);
  const compter = (filtre) => eleves.filter(filtre).reduce((s, r) => s + r.n, 0);
  const ecolage = registre(db, { reference });
  const moisCourant = reference.slice(0, 7);
  const parMois = ecolage.mois.map((mois, i) => ({
    mois,
    attendu: ecolage.lignes.reduce((s, l) => s + l.cases[i].du, 0),
    encaisse: ecolage.lignes.reduce((s, l) => s + Math.min(l.cases[i].paye, l.cases[i].du), 0),
  }));
  const paie = get(db, `
    SELECT COUNT(*) AS fiches, COALESCE(SUM(net), 0) AS total,
           COALESCE(SUM(CASE WHEN statut = 'paye' THEN net ELSE 0 END), 0) AS paye
    FROM salaires WHERE mois = ?`, moisCourant);

  return {
    reference,
    eleves: {
      total: compter(() => true),
      college: compter((r) => r.niveau && cycleDe(r.niveau) === 'college'),
      lycee: compter((r) => r.niveau && cycleDe(r.niveau) === 'lycee'),
      filles: compter((r) => r.sexe === 'F'),
      sans_classe: compter((r) => !r.niveau),
    },
    professeurs: get(db, "SELECT COUNT(*) AS n FROM professeurs WHERE statut = 'actif'").n,
    classes: get(db, 'SELECT COUNT(*) AS n FROM classes').n,
    ecolage: {
      mois: parMois,
      arriere: ecolage.lignes.reduce((s, l) => s + l.arriere, 0),
      en_retard: ecolage.lignes.filter((l) => l.arriere > 0).length,
    },
    paie: { mois: moisCourant, ...paie },
    evenements: all(db, 'SELECT * FROM evenements WHERE date_fin >= ? ORDER BY date_debut LIMIT 6', reference),
    annee: all(db, 'SELECT id, titre, type, date_debut, date_fin FROM evenements ORDER BY date_debut'),
    publications: all(db, `SELECT * FROM publications
      ORDER BY epingle DESC, date_publication DESC, id DESC LIMIT 4`),
    cours_non_places: get(db, `
      SELECT COALESCE(SUM(MAX(g.heures - (SELECT COUNT(*) FROM seances s
        WHERE s.classe_id = g.classe_id AND s.matiere_id = g.matiere_id), 0)), 0) AS n
      FROM programme g`).n,
  };
}

export const services = {
  'tableau.lire': (db, params) => tableauDeBord(db, params),
};
