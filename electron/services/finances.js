// Écolage mensuel des élèves et paie des professeurs.
import { all, get, run, insert, update, transaction } from '../db/database.js';
import { ErreurSaisie, texte, entier, date, parmi } from './validation.js';
import { MODES_PAIEMENT, aujourdHui, moisScolaires, libelleMois } from '../shared/constants.js';
import { lireParametres } from './parametres.js';
import { listerProfesseurs } from './scolarite.js';

/* ---------- Écolage ---------- */

export const montantDu = (frais, reduction) => Math.round((frais * (100 - reduction)) / 100);

/**
 * Situation d'écolage de chaque élève inscrit.
 * Un mois est dû à partir du mois d'inscription ; il est « en retard » s'il est
 * entamé (mois courant inclus) et pas entièrement réglé.
 */
export function registre(db, { classe_id: classeId = null, reference = aujourdHui() } = {}) {
  const p = lireParametres(db);
  const mois = moisScolaires(p.annee_scolaire, p.mois_debut, p.nombre_mois);
  const moisCourant = reference.slice(0, 7);
  const filtre = classeId ? 'AND e.classe_id = ?' : '';
  const args = classeId ? [Number(classeId)] : [];
  const eleves = all(db, `
    SELECT e.id, e.matricule, e.nom, e.prenom, e.reduction, e.date_inscription, e.telephone_tuteur, e.tuteur,
           c.id AS classe_id, c.nom AS classe, c.frais_mensuel, c.frais_inscription
    FROM eleves e JOIN classes c ON c.id = e.classe_id
    WHERE e.statut = 'inscrit' ${filtre}
    ORDER BY c.nom, e.nom COLLATE NOCASE, e.prenom COLLATE NOCASE`, ...args);
  const verses = new Map();
  for (const r of all(db, `SELECT eleve_id, mois, SUM(montant) AS total FROM paiements
                           WHERE annee = ? GROUP BY eleve_id, mois`, p.annee_scolaire)) {
    verses.set(`${r.eleve_id}|${r.mois}`, r.total);
  }

  const case_ = (eleve, cle, du) => {
    const paye = verses.get(`${eleve.id}|${cle}`) ?? 0;
    const echu = cle === 'inscription' || cle <= moisCourant;
    let etat;
    if (du === 0 && paye === 0) etat = 'exempt';
    else if (paye >= du) etat = 'paye';
    else if (paye > 0) etat = 'partiel';
    else etat = echu ? 'impaye' : 'a_venir';
    return { mois: cle, du, paye, reste: Math.max(du - paye, 0), etat, echu };
  };

  const lignes = eleves.map((eleve) => {
    const entree = eleve.date_inscription.slice(0, 7);
    const mensualite = montantDu(eleve.frais_mensuel, eleve.reduction);
    const inscription = case_(eleve, 'inscription', eleve.frais_inscription);
    const cases = mois.map((m) => case_(eleve, m, m < entree ? 0 : mensualite));
    const toutes = [inscription, ...cases];
    return {
      ...eleve,
      mensualite,
      inscription,
      cases,
      total_paye: toutes.reduce((s, c) => s + c.paye, 0),
      arriere: toutes.filter((c) => c.echu).reduce((s, c) => s + c.reste, 0),
    };
  });
  return { annee: p.annee_scolaire, mois, mois_courant: moisCourant, lignes };
}

function prochainRecu(db, jour) {
  const prefixe = `R${jour.slice(0, 4)}-`;
  const row = get(db, 'SELECT MAX(CAST(substr(recu, ?) AS INTEGER)) AS n FROM paiements WHERE recu LIKE ?',
    prefixe.length + 1, `${prefixe}%`);
  return `${prefixe}${String((row.n ?? 0) + 1).padStart(5, '0')}`;
}

/** Encaisse un ou plusieurs mois sous un même numéro de reçu. */
function encaisser(db, d) {
  const jour = date(d.date_paiement, 'Date du paiement') ?? aujourdHui();
  const mode = parmi(d.mode, MODES_PAIEMENT, 'Mode de paiement');
  const note = texte(d.note, 'Note', { max: 200 });
  if (!Array.isArray(d.lignes) || !d.lignes.length) throw new ErreurSaisie('Choisissez au moins un mois à régler.');
  return transaction(db, () => {
    const ligne = registre(db).lignes.find((l) => l.id === Number(d.eleve_id));
    if (!ligne) throw new ErreurSaisie('Cet élève n’est pas inscrit dans une classe.');
    const { annee_scolaire: annee } = lireParametres(db);
    const recu = prochainRecu(db, jour);
    const vus = new Set();
    for (const { mois, montant } of d.lignes) {
      const caseMois = mois === 'inscription' ? ligne.inscription : ligne.cases.find((c) => c.mois === mois);
      if (!caseMois || vus.has(mois)) throw new ErreurSaisie('Mois non valide pour cette année scolaire.');
      vus.add(mois);
      const somme = entier(montant, 'Montant', { min: 1 });
      if (somme > caseMois.reste) {
        throw new ErreurSaisie(`${libelleMois(mois)} : le montant dépasse le reste à payer (${caseMois.reste}).`);
      }
      insert(db, 'paiements', {
        eleve_id: ligne.id, annee, mois, montant: somme, date_paiement: jour, mode, recu, note,
      });
    }
    return recu;
  });
}

const selectPaiements = `
  SELECT p.*, e.nom, e.prenom, e.matricule, c.nom AS classe
  FROM paiements p JOIN eleves e ON e.id = p.eleve_id LEFT JOIN classes c ON c.id = e.classe_id`;

function journal(db, { du, au } = {}) {
  const { annee_scolaire: annee } = lireParametres(db);
  return all(db, `${selectPaiements}
    WHERE p.annee = ? AND p.date_paiement >= ? AND p.date_paiement <= ?
    ORDER BY p.date_paiement DESC, p.recu DESC, p.mois`,
  annee, du || '0000-00-00', au || '9999-99-99');
}

function recuComplet(db, { recu }) {
  const lignes = all(db, `${selectPaiements} WHERE p.recu = ? ORDER BY p.mois`, String(recu));
  if (!lignes.length) throw new ErreurSaisie('Reçu introuvable.');
  return lignes;
}

/* ---------- Salaires ---------- */

export function calculerSalaire({ base, primes = 0, retenues = 0 }, taux) {
  const cotisations = Math.round(((base + primes) * taux) / 100);
  return { cotisations, net: base + primes - cotisations - retenues };
}

const listerSalaires = (db, { mois }) => all(db, `
  SELECT s.*, p.nom, p.prenom, p.matricule, p.compte, p.cin
  FROM salaires s JOIN professeurs p ON p.id = s.professeur_id
  WHERE s.mois = ? ORDER BY p.nom COLLATE NOCASE`, mois);

const verifierMois = (mois) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mois)) throw new ErreurSaisie('Mois invalide.');
  return mois;
};

/** Crée les fiches manquantes du mois et met à jour celles qui ne sont pas encore payées si demandé. */
function genererPaie(db, { mois, recalculer = false }) {
  verifierMois(mois);
  const p = lireParametres(db);
  return transaction(db, () => {
    let creees = 0;
    let majs = 0;
    for (const prof of listerProfesseurs(db).filter((x) => x.statut === 'actif')) {
      const existante = get(db, 'SELECT * FROM salaires WHERE professeur_id = ? AND mois = ?', prof.id, mois);
      if (existante && (!recalculer || existante.statut === 'paye')) continue;
      const vacataire = prof.type_contrat === 'vacataire';
      const heures = vacataire ? prof.heures_hebdo * p.semaines_par_mois : 0;
      const base = vacataire ? Math.round(heures * prof.taux_horaire) : prof.salaire_base;
      const primes = existante?.primes ?? 0;
      const retenues = existante?.retenues ?? 0;
      const valeurs = {
        professeur_id: prof.id,
        mois,
        type_contrat: prof.type_contrat,
        heures,
        taux_horaire: vacataire ? prof.taux_horaire : 0,
        base,
        primes,
        retenues,
        ...calculerSalaire({ base, primes, retenues }, p.taux_cotisation),
        mode: prof.mode_paiement,
      };
      if (existante) {
        update(db, 'salaires', existante.id, valeurs);
        majs += 1;
      } else {
        insert(db, 'salaires', valeurs);
        creees += 1;
      }
    }
    return { creees, majs };
  });
}

function modifierSalaire(db, d) {
  const fiche = get(db, 'SELECT * FROM salaires WHERE id = ?', Number(d.id));
  if (!fiche) throw new ErreurSaisie('Fiche de paie introuvable.');
  if (fiche.statut === 'paye') throw new ErreurSaisie('Annulez d’abord le paiement pour modifier cette fiche.');
  const vacataire = fiche.type_contrat === 'vacataire';
  const heures = vacataire ? Number(d.heures) || 0 : 0;
  const taux = vacataire ? entier(d.taux_horaire, 'Taux horaire') : 0;
  if (heures < 0 || heures > 400) throw new ErreurSaisie('Heures : valeur invalide.');
  const base = vacataire ? Math.round(heures * taux) : entier(d.base, 'Salaire de base');
  const primes = entier(d.primes, 'Primes');
  const retenues = entier(d.retenues, 'Autres retenues');
  const calcul = calculerSalaire({ base, primes, retenues }, lireParametres(db).taux_cotisation);
  if (calcul.net < 0) throw new ErreurSaisie('Les retenues dépassent le salaire.');
  return update(db, 'salaires', fiche.id, {
    heures, taux_horaire: taux, base, primes, retenues, ...calcul, note: texte(d.note, 'Note', { max: 300 }),
  });
}

function payer(db, { ids, date_paiement: jourSaisi, mode }) {
  const jour = date(jourSaisi, 'Date de paiement') ?? aujourdHui();
  return transaction(db, () => {
    let n = 0;
    for (const id of ids) {
      const fiche = get(db, "SELECT * FROM salaires WHERE id = ? AND statut = 'en_attente'", Number(id));
      if (!fiche) continue;
      update(db, 'salaires', fiche.id, {
        statut: 'paye',
        date_paiement: jour,
        mode: mode ? parmi(mode, MODES_PAIEMENT, 'Mode de paiement') : fiche.mode,
      });
      n += 1;
    }
    return n;
  });
}

export const services = {
  'ecolage.registre': (db, params) => registre(db, params),
  'ecolage.encaisser': encaisser,
  'ecolage.journal': journal,
  'ecolage.recu': recuComplet,
  'ecolage.annuler': (db, { id }) => {
    run(db, 'DELETE FROM paiements WHERE id = ?', Number(id));
    return true;
  },

  'salaires.lister': listerSalaires,
  'salaires.generer': genererPaie,
  'salaires.modifier': modifierSalaire,
  'salaires.payer': payer,
  'salaires.annulerPaiement': (db, { id }) => update(db, 'salaires', Number(id), {
    statut: 'en_attente', date_paiement: null,
  }),
  'salaires.supprimer': (db, { id }) => {
    run(db, "DELETE FROM salaires WHERE id = ? AND statut = 'en_attente'", Number(id));
    return true;
  },
};
