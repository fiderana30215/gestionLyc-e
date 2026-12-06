// CRUD des élèves, professeurs, classes, matières et programmes.
import { all, get, run, insert, update, transaction } from '../db/database.js';
import { ErreurSaisie, texte, entier, date, parmi, image } from './validation.js';
import { NIVEAUX, MODES_PAIEMENT, aujourdHui } from '../shared/constants.js';
import { lireParametres } from './parametres.js';

const codesNiveaux = NIVEAUX.map((n) => n.code);
const ordreNiveau = `CASE c.niveau ${codesNiveaux.map((c, i) => `WHEN '${c}' THEN ${i}`).join(' ')} ELSE 99 END`;

export function prochainMatricule(db, table, prefixe) {
  const rows = all(db, `SELECT matricule FROM ${table} WHERE matricule LIKE ?`, `${prefixe}%`);
  const max = rows.reduce((m, r) => Math.max(m, Number(r.matricule.slice(prefixe.length)) || 0), 0);
  return `${prefixe}${String(max + 1).padStart(4, '0')}`;
}

function unique(error, message) {
  if (String(error.message).includes('UNIQUE constraint failed')) throw new ErreurSaisie(message);
  throw error;
}

/* ---------- Élèves ---------- */

const listerEleves = (db) => all(db, `
  SELECT e.*, c.nom AS classe, c.niveau AS niveau,
         (SELECT COUNT(*) FROM paiements p WHERE p.eleve_id = e.id) AS nombre_paiements
  FROM eleves e LEFT JOIN classes c ON c.id = e.classe_id
  ORDER BY e.nom COLLATE NOCASE, e.prenom COLLATE NOCASE
`);

function enregistrerEleve(db, d) {
  const valeurs = {
    nom: texte(d.nom, 'Nom', { requis: true, max: 80 }).toLocaleUpperCase('fr'),
    prenom: texte(d.prenom, 'Prénom', { max: 120 }),
    sexe: parmi(d.sexe, ['M', 'F'], 'Sexe'),
    date_naissance: date(d.date_naissance, 'Date de naissance'),
    lieu_naissance: texte(d.lieu_naissance, 'Lieu de naissance', { max: 100 }),
    adresse: texte(d.adresse, 'Adresse', { max: 200 }),
    classe_id: d.classe_id ? Number(d.classe_id) : null,
    nom_pere: texte(d.nom_pere, 'Nom du père', { max: 120 }),
    nom_mere: texte(d.nom_mere, 'Nom de la mère', { max: 120 }),
    tuteur: texte(d.tuteur, 'Tuteur', { max: 120 }),
    telephone_tuteur: texte(d.telephone_tuteur, 'Téléphone', { max: 60 }),
    date_inscription: date(d.date_inscription, 'Date d’inscription') ?? aujourdHui(),
    statut: parmi(d.statut, ['inscrit', 'parti', 'exclu'], 'Statut'),
    reduction: entier(d.reduction, 'Réduction (%)', { max: 100 }),
    photo: image(d.photo, 'Photo'),
    observations: texte(d.observations, 'Observations', { max: 1000 }),
  };
  const saisi = texte(d.matricule, 'Matricule', { max: 30 });
  const annee = lireParametres(db).annee_scolaire.slice(2, 4);
  valeurs.matricule = saisi ?? prochainMatricule(db, 'eleves', `E${annee}-`);
  try {
    return d.id ? update(db, 'eleves', Number(d.id), valeurs) : insert(db, 'eleves', valeurs);
  } catch (error) {
    return unique(error, `Le matricule ${valeurs.matricule} est déjà attribué.`);
  }
}

/* ---------- Professeurs ---------- */

export function listerProfesseurs(db) {
  const matieres = all(db, `
    SELECT pm.professeur_id, m.id, m.nom FROM professeur_matieres pm
    JOIN matieres m ON m.id = pm.matiere_id ORDER BY m.nom`);
  const indispos = all(db, 'SELECT * FROM professeur_indisponibilites');
  const charges = all(db, 'SELECT professeur_id, COUNT(*) AS heures FROM seances GROUP BY professeur_id');
  return all(db, 'SELECT * FROM professeurs ORDER BY nom COLLATE NOCASE, prenom COLLATE NOCASE').map((p) => ({
    ...p,
    matieres: matieres.filter((m) => m.professeur_id === p.id).map(({ id, nom }) => ({ id, nom })),
    indisponibilites: indispos.filter((i) => i.professeur_id === p.id).map((i) => `${i.jour}-${i.creneau}`),
    heures_hebdo: charges.find((c) => c.professeur_id === p.id)?.heures ?? 0,
  }));
}

function detailsProfesseur(db, { id }) {
  const professeurId = Number(id);
  const classes = all(db, `
    SELECT c.id AS classe_id, c.nom AS classe, m.id AS matiere_id, m.nom AS matiere,
           g.heures, COUNT(s.id) AS heures_planifiees
    FROM programme g
    JOIN classes c ON c.id = g.classe_id
    JOIN matieres m ON m.id = g.matiere_id
    LEFT JOIN seances s ON s.classe_id = g.classe_id AND s.matiere_id = g.matiere_id
      AND s.professeur_id = g.professeur_id
    WHERE g.professeur_id = ?
    GROUP BY c.id, m.id
    ORDER BY c.nom COLLATE NOCASE, m.nom COLLATE NOCASE`, professeurId);
  const historique = all(db, `
    SELECT mois, type_contrat, heures, taux_horaire, base, primes, cotisations, retenues,
           net, statut, date_paiement, mode, note
    FROM salaires
    WHERE professeur_id = ?
    ORDER BY mois DESC`, professeurId);
  return { classes, historique };
}

function enregistrerProfesseur(db, d) {
  const valeurs = {
    nom: texte(d.nom, 'Nom', { requis: true, max: 80 }).toLocaleUpperCase('fr'),
    prenom: texte(d.prenom, 'Prénom', { max: 120 }),
    sexe: parmi(d.sexe, ['M', 'F'], 'Sexe'),
    date_naissance: date(d.date_naissance, 'Date de naissance'),
    cin: texte(d.cin, 'N° CIN', { max: 40 }),
    telephone: texte(d.telephone, 'Téléphone', { max: 60 }),
    email: texte(d.email, 'E-mail', { max: 120 }),
    adresse: texte(d.adresse, 'Adresse', { max: 200 }),
    date_embauche: date(d.date_embauche, 'Date d’embauche'),
    type_contrat: parmi(d.type_contrat, ['permanent', 'vacataire'], 'Contrat'),
    salaire_base: entier(d.salaire_base, 'Salaire mensuel'),
    taux_horaire: entier(d.taux_horaire, 'Taux horaire'),
    heures_max: entier(d.heures_max, 'Heures maximum par semaine', { min: 1, max: 60, defaut: 24 }),
    mode_paiement: parmi(d.mode_paiement, MODES_PAIEMENT, 'Mode de paiement'),
    compte: texte(d.compte, 'Compte', { max: 80 }),
    statut: parmi(d.statut, ['actif', 'inactif'], 'Statut'),
  };
  valeurs.matricule = texte(d.matricule, 'Matricule', { max: 30 })
    ?? prochainMatricule(db, 'professeurs', 'P-');
  return transaction(db, () => {
    let id;
    try {
      id = d.id ? update(db, 'professeurs', Number(d.id), valeurs) : insert(db, 'professeurs', valeurs);
    } catch (error) {
      return unique(error, `Le matricule ${valeurs.matricule} est déjà attribué.`);
    }
    if (Array.isArray(d.matiere_ids)) {
      run(db, 'DELETE FROM professeur_matieres WHERE professeur_id = ?', id);
      for (const matiere of new Set(d.matiere_ids.map(Number))) {
        insert(db, 'professeur_matieres', { professeur_id: id, matiere_id: matiere });
      }
    }
    if (Array.isArray(d.indisponibilites)) {
      run(db, 'DELETE FROM professeur_indisponibilites WHERE professeur_id = ?', id);
      for (const cle of new Set(d.indisponibilites)) {
        const [jour, creneau] = String(cle).split('-').map(Number);
        insert(db, 'professeur_indisponibilites', { professeur_id: id, jour, creneau });
      }
    }
    return id;
  });
}

/* ---------- Classes, matières, programme ---------- */

export const listerClasses = (db) => all(db, `
  SELECT c.*,
    (SELECT COUNT(*) FROM eleves e WHERE e.classe_id = c.id AND e.statut = 'inscrit') AS effectif,
    (SELECT COALESCE(SUM(heures), 0) FROM programme g WHERE g.classe_id = c.id) AS heures,
    (SELECT COUNT(*) FROM seances s WHERE s.classe_id = c.id) AS seances
  FROM classes c ORDER BY ${ordreNiveau}, c.nom COLLATE NOCASE
`);

function enregistrerClasse(db, d) {
  const valeurs = {
    nom: texte(d.nom, 'Nom de la classe', { requis: true, max: 40 }),
    niveau: parmi(d.niveau, codesNiveaux, 'Niveau'),
    serie: texte(d.serie, 'Série', { max: 20 }),
    salle: texte(d.salle, 'Salle', { max: 40 }),
    frais_mensuel: entier(d.frais_mensuel, 'Écolage mensuel'),
    frais_inscription: entier(d.frais_inscription, 'Droit d’inscription'),
  };
  try {
    return d.id ? update(db, 'classes', Number(d.id), valeurs) : insert(db, 'classes', valeurs);
  } catch (error) {
    return unique(error, `La classe « ${valeurs.nom} » existe déjà.`);
  }
}

function enregistrerMatiere(db, d) {
  const couleur = /^#[0-9a-f]{6}$/i.test(d.couleur) ? d.couleur : '#2457a6';
  const valeurs = {
    nom: texte(d.nom, 'Nom de la matière', { requis: true, max: 60 }),
    code: texte(d.code, 'Abréviation', { max: 8 }),
    couleur,
  };
  try {
    return d.id ? update(db, 'matieres', Number(d.id), valeurs) : insert(db, 'matieres', valeurs);
  } catch (error) {
    return unique(error, `La matière « ${valeurs.nom} » existe déjà.`);
  }
}

const lireProgramme = (db, classeId) => all(db, `
  SELECT g.*, m.nom AS matiere, m.couleur
  FROM programme g JOIN matieres m ON m.id = g.matiere_id
  WHERE g.classe_id = ? ORDER BY m.nom`, Number(classeId));

function enregistrerProgramme(db, { classe_id: classeId, lignes }) {
  const id = Number(classeId);
  const vues = new Set();
  const propres = lignes.map((l) => {
    const matiere = Number(l.matiere_id);
    if (!matiere) throw new ErreurSaisie('Choisissez une matière sur chaque ligne.');
    if (vues.has(matiere)) throw new ErreurSaisie('Une matière figure deux fois dans le programme.');
    vues.add(matiere);
    return {
      classe_id: id,
      matiere_id: matiere,
      heures: entier(l.heures, 'Heures par semaine', { min: 1, max: 20 }),
      professeur_id: l.professeur_id ? Number(l.professeur_id) : null,
    };
  });
  return transaction(db, () => {
    run(db, 'DELETE FROM programme WHERE classe_id = ?', id);
    for (const ligne of propres) insert(db, 'programme', ligne);
    // Retire de l'emploi du temps les matières sorties du programme.
    run(db, `DELETE FROM seances WHERE classe_id = ?
             AND matiere_id NOT IN (SELECT matiere_id FROM programme WHERE classe_id = ?)`, id, id);
    return true;
  });
}

function transferer(db, { source, destination }) {
  const de = Number(source);
  const vers = destination ? Number(destination) : null;
  if (de === vers) throw new ErreurSaisie('Choisissez deux classes différentes.');
  const result = run(db, "UPDATE eleves SET classe_id = ? WHERE classe_id = ? AND statut = 'inscrit'", vers, de);
  return Number(result.changes);
}

const supprimer = (table) => (db, { id }) => {
  run(db, `DELETE FROM ${table} WHERE id = ?`, Number(id));
  return true;
};

export const services = {
  'eleves.lister': (db) => listerEleves(db),
  'eleves.enregistrer': enregistrerEleve,
  'eleves.supprimer': supprimer('eleves'),

  'professeurs.lister': (db) => listerProfesseurs(db),
  'professeurs.details': detailsProfesseur,
  'professeurs.enregistrer': enregistrerProfesseur,
  'professeurs.supprimer': supprimer('professeurs'),

  'classes.lister': (db) => listerClasses(db),
  'classes.enregistrer': enregistrerClasse,
  'classes.supprimer': (db, params) => {
    const n = get(db, 'SELECT COUNT(*) AS n FROM eleves WHERE classe_id = ?', Number(params.id)).n;
    if (n) throw new ErreurSaisie(`Cette classe contient encore ${n} élève(s). Transférez-les d’abord.`);
    return supprimer('classes')(db, params);
  },
  'classes.transferer': transferer,

  'matieres.lister': (db) => all(db, `
    SELECT m.*, (SELECT COUNT(*) FROM professeur_matieres pm WHERE pm.matiere_id = m.id) AS professeurs,
           (SELECT COUNT(*) FROM programme g WHERE g.matiere_id = m.id) AS classes
    FROM matieres m ORDER BY m.nom COLLATE NOCASE`),
  'matieres.enregistrer': enregistrerMatiere,
  'matieres.supprimer': supprimer('matieres'),

  'programme.lire': (db, { classe_id: id }) => lireProgramme(db, id),
  'programme.enregistrer': enregistrerProgramme,
};
