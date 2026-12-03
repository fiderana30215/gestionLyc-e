// Emploi du temps (génération et retouches), agenda et publications.
import { all, get, run, insert, update, transaction } from '../db/database.js';
import { ErreurSaisie, texte, date, parmi } from './validation.js';
import { TYPES_EVENEMENT, TYPES_PUBLICATION, PUBLICS, JOURS, aujourdHui } from '../shared/constants.js';
import { lireParametres } from './parametres.js';
import { listerProfesseurs } from './scolarite.js';
import { genererEmploiDuTemps } from './generateur.js';

const listerSeances = (db) => all(db, `
  SELECT s.*, c.nom AS classe, c.salle, m.nom AS matiere, m.code, m.couleur,
         p.nom AS prof_nom, p.prenom AS prof_prenom
  FROM seances s
  JOIN classes c ON c.id = s.classe_id
  JOIN matieres m ON m.id = s.matiere_id
  LEFT JOIN professeurs p ON p.id = s.professeur_id
  ORDER BY s.jour, s.creneau`);

function generer(db, { conserver_verrous: conserver = true, graine } = {}) {
  const p = lireParametres(db);
  const lignes = all(db, 'SELECT classe_id, matiere_id, heures, professeur_id FROM programme');
  if (!lignes.length) {
    throw new ErreurSaisie('Définissez d’abord le programme des classes (matières et heures par semaine).');
  }
  const professeurs = listerProfesseurs(db)
    .filter((x) => x.statut === 'actif')
    .map((x) => ({
      id: x.id,
      heures_max: x.heures_max,
      matieres: new Set(x.matieres.map((m) => m.id)),
      indisponibles: new Set(x.indisponibilites),
    }));
  const verrouilles = conserver
    ? all(db, 'SELECT classe_id, matiere_id, professeur_id, jour, creneau FROM seances WHERE verrouille = 1')
    : [];
  const resultat = genererEmploiDuTemps({
    jours: p.jours,
    nombre: p.creneaux.length,
    fermes: new Set(p.fermes),
    lignes,
    professeurs,
    verrouilles,
    graine: graine ?? Date.now() % 100000,
  });
  transaction(db, () => {
    run(db, 'DELETE FROM seances');
    for (const s of resultat.seances) insert(db, 'seances', s);
  });
  const noms = (table, id) => get(db, `SELECT nom FROM ${table} WHERE id = ?`, id)?.nom;
  return {
    places: resultat.seances.length,
    demandes: resultat.demandes,
    nonPlaces: resultat.nonPlaces.map((n) => ({
      ...n, classe: noms('classes', n.classe_id), matiere: noms('matieres', n.matiere_id),
    })),
  };
}

function verifierCreneau(p, jour, creneau) {
  if (!p.jours.includes(jour) || creneau < 0 || creneau >= p.creneaux.length || p.fermes.includes(`${jour}-${creneau}`)) {
    throw new ErreurSaisie('Ce créneau n’est pas ouvert aux cours.');
  }
}

function verifierProfesseur(db, professeurId, jour, creneau, ignores = []) {
  if (!professeurId) return;
  const prof = get(db, 'SELECT nom FROM professeurs WHERE id = ?', professeurId);
  const quand = `${JOURS[jour].toLowerCase()} (créneau ${creneau + 1})`;
  if (get(db, 'SELECT 1 AS x FROM professeur_indisponibilites WHERE professeur_id = ? AND jour = ? AND creneau = ?',
    professeurId, jour, creneau)) {
    throw new ErreurSaisie(`${prof.nom} n’est pas disponible le ${quand}.`);
  }
  const autre = all(db, `SELECT s.id, c.nom AS classe FROM seances s JOIN classes c ON c.id = s.classe_id
    WHERE s.professeur_id = ? AND s.jour = ? AND s.creneau = ?`, professeurId, jour, creneau)
    .find((s) => !ignores.includes(s.id));
  if (autre) throw new ErreurSaisie(`${prof.nom} a déjà cours avec la ${autre.classe} le ${quand}.`);
}

function enregistrerSeance(db, d) {
  const p = lireParametres(db);
  const jour = Number(d.jour);
  const creneau = Number(d.creneau);
  verifierCreneau(p, jour, creneau);
  const valeurs = {
    classe_id: Number(d.classe_id),
    matiere_id: Number(d.matiere_id),
    professeur_id: d.professeur_id ? Number(d.professeur_id) : null,
    jour,
    creneau,
    verrouille: d.verrouille ? 1 : 0,
  };
  if (!valeurs.matiere_id) throw new ErreurSaisie('Choisissez une matière.');
  const existante = get(db, 'SELECT id FROM seances WHERE classe_id = ? AND jour = ? AND creneau = ?',
    valeurs.classe_id, jour, creneau);
  verifierProfesseur(db, valeurs.professeur_id, jour, creneau, existante ? [existante.id] : []);
  return existante ? update(db, 'seances', existante.id, valeurs) : insert(db, 'seances', valeurs);
}

/** Déplace une séance ; si la case visée est occupée dans la même classe, les deux sont échangées. */
function deplacer(db, d) {
  const p = lireParametres(db);
  const seance = get(db, 'SELECT * FROM seances WHERE id = ?', Number(d.id));
  if (!seance) throw new ErreurSaisie('Séance introuvable.');
  const jour = Number(d.jour);
  const creneau = Number(d.creneau);
  verifierCreneau(p, jour, creneau);
  const cible = get(db, 'SELECT * FROM seances WHERE classe_id = ? AND jour = ? AND creneau = ?',
    seance.classe_id, jour, creneau);
  if (cible?.id === seance.id) return true;
  const ignores = [seance.id, cible?.id];
  verifierProfesseur(db, seance.professeur_id, jour, creneau, ignores);
  if (cible) verifierProfesseur(db, cible.professeur_id, seance.jour, seance.creneau, ignores);
  return transaction(db, () => {
    // Les deux séances sont recréées pour respecter les contraintes d'unicité.
    run(db, 'DELETE FROM seances WHERE id IN (?, ?)', seance.id, cible?.id ?? -1);
    insert(db, 'seances', { ...seance, jour, creneau });
    if (cible) insert(db, 'seances', { ...cible, jour: seance.jour, creneau: seance.creneau });
    return true;
  });
}

/* ---------- Agenda ---------- */

function enregistrerEvenement(db, d) {
  const debut = date(d.date_debut, 'Date de début', { requis: true });
  const fin = date(d.date_fin, 'Date de fin') ?? debut;
  if (fin < debut) throw new ErreurSaisie('La date de fin précède la date de début.');
  const valeurs = {
    titre: texte(d.titre, 'Titre', { requis: true, max: 150 }),
    type: parmi(d.type, Object.keys(TYPES_EVENEMENT), 'Type', 'autre'),
    date_debut: debut,
    date_fin: fin,
    lieu: texte(d.lieu, 'Lieu', { max: 120 }),
    public: parmi(d.public, PUBLICS, 'Public'),
    description: texte(d.description, 'Description', { max: 2000 }),
  };
  return d.id ? update(db, 'evenements', Number(d.id), valeurs) : insert(db, 'evenements', valeurs);
}

/* ---------- Annonces et nouvelles ---------- */

function enregistrerPublication(db, d) {
  const valeurs = {
    type: parmi(d.type, TYPES_PUBLICATION, 'Type'),
    titre: texte(d.titre, 'Titre', { requis: true, max: 180 }),
    contenu: texte(d.contenu, 'Texte', { requis: true, max: 20000 }),
    public: parmi(d.public, PUBLICS, 'Public'),
    date_publication: date(d.date_publication, 'Date') ?? aujourdHui(),
    auteur: texte(d.auteur, 'Signataire', { max: 120 }),
    important: d.important ? 1 : 0,
    epingle: d.epingle ? 1 : 0,
  };
  return d.id ? update(db, 'publications', Number(d.id), valeurs) : insert(db, 'publications', valeurs);
}

const supprimer = (table) => (db, { id }) => {
  run(db, `DELETE FROM ${table} WHERE id = ?`, Number(id));
  return true;
};

export const services = {
  'edt.lister': (db) => listerSeances(db),
  'edt.generer': generer,
  'edt.enregistrer': enregistrerSeance,
  'edt.deplacer': deplacer,
  'edt.supprimer': supprimer('seances'),
  'edt.vider': (db) => {
    run(db, 'DELETE FROM seances');
    return true;
  },

  'agenda.lister': (db) => all(db, 'SELECT * FROM evenements ORDER BY date_debut, titre'),
  'agenda.enregistrer': enregistrerEvenement,
  'agenda.supprimer': supprimer('evenements'),

  'publications.lister': (db) => all(db,
    'SELECT * FROM publications ORDER BY epingle DESC, date_publication DESC, id DESC'),
  'publications.enregistrer': enregistrerPublication,
  'publications.supprimer': supprimer('publications'),
};
