// Gestion des évaluations, notes et moyennes des élèves.
import { all, get, insert, update, run, transaction } from '../db/database.js';
import { ErreurSaisie, texte, date, parmi } from './validation.js';

const PERIODES = ['Trimestre 1', 'Trimestre 2', 'Trimestre 3', 'Annuel'];

function nombre(value, label, { min = 0, max = 1000, defaut = null } = {}) {
  if (value === '' || value == null) return defaut;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new ErreurSaisie(`${label} : nombre invalide.`);
  if (number < min || number > max) throw new ErreurSaisie(`${label} : la valeur doit être entre ${min} et ${max}.`);
  return number;
}

function evaluation(db, id) {
  const row = get(db, `
    SELECT e.*, c.nom AS classe, m.nom AS matiere
    FROM evaluations e
    JOIN classes c ON c.id = e.classe_id
    JOIN matieres m ON m.id = e.matiere_id
    WHERE e.id = ?`, Number(id));
  if (!row) throw new ErreurSaisie('Évaluation introuvable.');
  return row;
}

function listerEvaluations(db, { classe_id, periode, matiere_id }) {
  const clauses = [];
  const params = [];
  if (classe_id) {
    clauses.push('e.classe_id = ?');
    params.push(Number(classe_id));
  }
  if (periode) {
    clauses.push('e.periode = ?');
    params.push(periode);
  }
  if (matiere_id) {
    clauses.push('e.matiere_id = ?');
    params.push(Number(matiere_id));
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return all(db, `
    SELECT e.*, c.nom AS classe, m.nom AS matiere,
           (SELECT COUNT(*) FROM notes n WHERE n.evaluation_id = e.id AND n.note IS NOT NULL) AS notes_saisies
    FROM evaluations e
    JOIN classes c ON c.id = e.classe_id
    JOIN matieres m ON m.id = e.matiere_id
    ${where}
    ORDER BY e.date_evaluation DESC, e.titre COLLATE NOCASE`, ...params);
}

function enregistrerEvaluation(db, d) {
  const classeId = Number(d.classe_id);
  const matiereId = Number(d.matiere_id);
  if (!get(db, 'SELECT id FROM classes WHERE id = ?', classeId)) throw new ErreurSaisie('Classe introuvable.');
  if (!get(db, 'SELECT id FROM matieres WHERE id = ?', matiereId)) throw new ErreurSaisie('Matière introuvable.');
  const bareme = nombre(d.bareme, 'Barème', { min: 1, max: 1000, defaut: 20 });
  const coefficient = nombre(d.coefficient, 'Coefficient', { min: 0.1, max: 100, defaut: 1 });
  const valeurs = {
    classe_id: classeId,
    matiere_id: matiereId,
    nature: parmi(d.nature, ['evaluation', 'examen'], 'Nature'),
    periode: parmi(d.periode, PERIODES, 'Période'),
    titre: texte(d.titre, 'Titre', { requis: true, max: 100 }),
    date_evaluation: date(d.date_evaluation, 'Date', { requis: true }),
    bareme,
    coefficient,
  };
  return d.id ? update(db, 'evaluations', Number(d.id), valeurs) : insert(db, 'evaluations', valeurs);
}

function lireNotes(db, { evaluation_id }) {
  const evalRow = evaluation(db, evaluation_id);
  const eleves = all(db, `
    SELECT e.id, e.matricule, e.nom, e.prenom,
           n.note, n.appreciation
    FROM eleves e
    LEFT JOIN notes n ON n.eleve_id = e.id AND n.evaluation_id = ?
    WHERE e.classe_id = ? AND e.statut = 'inscrit'
    ORDER BY e.nom COLLATE NOCASE, e.prenom COLLATE NOCASE`, Number(evaluation_id), evalRow.classe_id);
  return { evaluation: evalRow, eleves };
}

function enregistrerNotes(db, { evaluation_id, lignes }) {
  const evalRow = evaluation(db, evaluation_id);
  if (!Array.isArray(lignes)) throw new ErreurSaisie('Aucune note à enregistrer.');
  const propres = lignes.map((ligne) => {
    const eleveId = Number(ligne.eleve_id);
    if (!get(db, "SELECT id FROM eleves WHERE id = ? AND classe_id = ? AND statut = 'inscrit'", eleveId, evalRow.classe_id)) {
      throw new ErreurSaisie('Un élève ne fait pas partie de cette classe.');
    }
    const note = ligne.note === '' || ligne.note == null ? null : nombre(ligne.note, 'Note', { min: 0, max: evalRow.bareme });
    return {
      eleve_id: eleveId,
      note,
      appreciation: texte(ligne.appreciation, 'Appréciation', { max: 300 }),
    };
  });
  return transaction(db, () => {
    run(db, 'DELETE FROM notes WHERE evaluation_id = ?', Number(evaluation_id));
    for (const ligne of propres) {
      insert(db, 'notes', { evaluation_id: Number(evaluation_id), ...ligne });
    }
    return true;
  });
}

function supprimerEvaluation(db, { id }) {
  run(db, 'DELETE FROM evaluations WHERE id = ?', Number(id));
  return true;
}

function bulletin(db, { classe_id, periode }) {
  if (!classe_id) throw new ErreurSaisie('Choisissez une classe.');
  const eleves = all(db, `
    SELECT id, matricule, nom, prenom
    FROM eleves
    WHERE classe_id = ? AND statut = 'inscrit'
    ORDER BY nom COLLATE NOCASE, prenom COLLATE NOCASE`, Number(classe_id));
  const matieres = all(db, `
    SELECT DISTINCT m.id, m.nom
    FROM evaluations e JOIN matieres m ON m.id = e.matiere_id
    WHERE e.classe_id = ? AND e.periode = ?
    ORDER BY m.nom COLLATE NOCASE`, Number(classe_id), periode);

  const lignes = eleves.map((eleve) => {
    let totalPondere = 0;
    let totalCoefficients = 0;
    const moyennes = matieres.map((matiere) => {
      const notes = all(db, `
        SELECT n.note, e.bareme, e.coefficient
        FROM evaluations e
        JOIN notes n ON n.evaluation_id = e.id
        WHERE e.classe_id = ? AND e.periode = ? AND e.matiere_id = ? AND n.eleve_id = ?`,
      Number(classe_id), periode, matiere.id, eleve.id);
      if (!notes.length) return { matiere_id: matiere.id, moyenne: null };
      let somme = 0;
      let coeff = 0;
      for (const ligne of notes) {
        if (ligne.note == null) continue;
        const note20 = ligne.note * 20 / ligne.bareme;
        somme += note20 * ligne.coefficient;
        coeff += ligne.coefficient;
      }
      if (!coeff) return { matiere_id: matiere.id, moyenne: null };
      const moyenne = somme / coeff;
      totalPondere += moyenne * coeff;
      totalCoefficients += coeff;
      return { matiere_id: matiere.id, moyenne };
    });
    return {
      ...eleve,
      moyennes,
      moyenne_generale: totalCoefficients ? totalPondere / totalCoefficients : null,
    };
  });
  lignes.sort((a, b) => (
    (a.moyenne_generale ?? Number.POSITIVE_INFINITY) - (b.moyenne_generale ?? Number.POSITIVE_INFINITY)
      || `${a.nom} ${a.prenom ?? ''}`.localeCompare(`${b.nom} ${b.prenom ?? ''}`, 'fr')
  ));
  return { matieres, lignes };
}

function lireBulletinEleve(db, { eleve_id, periode }) {
  const eleveId = Number(eleve_id);
  const eleve = get(db, `
    SELECT e.*, c.nom AS classe
    FROM eleves e LEFT JOIN classes c ON c.id = e.classe_id
    WHERE e.id = ?`, eleveId);
  if (!eleve) throw new ErreurSaisie('Élève introuvable.');
  if (!eleve.classe_id) return { eleve, evaluations: [], matieres: [], moyenne_generale: null };

  const clauses = ['e.classe_id = ?'];
  const params = [eleve.classe_id];
  if (periode) {
    clauses.push('e.periode = ?');
    params.push(periode);
  }
  const evaluations = all(db, `
    SELECT e.id, e.nature, e.periode, e.titre, e.date_evaluation, e.bareme, e.coefficient,
           m.id AS matiere_id, m.nom AS matiere,
           n.note, n.appreciation
    FROM evaluations e
    JOIN matieres m ON m.id = e.matiere_id
    LEFT JOIN notes n ON n.evaluation_id = e.id AND n.eleve_id = ?
    WHERE ${clauses.join(' AND ')}
    ORDER BY m.nom COLLATE NOCASE, e.date_evaluation DESC, e.titre COLLATE NOCASE`,
  eleveId, ...params);

  const parMatiere = new Map();
  let totalPondere = 0;
  let totalCoefficients = 0;
  for (const evaluation of evaluations) {
    if (!parMatiere.has(evaluation.matiere_id)) {
      parMatiere.set(evaluation.matiere_id, { matiere_id: evaluation.matiere_id, matiere: evaluation.matiere, evaluations: [] });
    }
    parMatiere.get(evaluation.matiere_id).evaluations.push(evaluation);
  }
  const matieres = [...parMatiere.values()].map((matiere) => {
    let somme = 0;
    let coeff = 0;
    for (const evaluation of matiere.evaluations) {
      if (evaluation.note == null) continue;
      const note20 = evaluation.note * 20 / evaluation.bareme;
      somme += note20 * evaluation.coefficient;
      coeff += evaluation.coefficient;
    }
    const moyenne = coeff ? somme / coeff : null;
    if (moyenne != null) {
      totalPondere += moyenne * coeff;
      totalCoefficients += coeff;
    }
    return { ...matiere, moyenne };
  });
  return {
    eleve,
    evaluations,
    matieres,
    moyenne_generale: totalCoefficients ? totalPondere / totalCoefficients : null,
  };
}

function enregistrerBulletinEleve(db, { eleve_id, periode, lignes }) {
  const eleveId = Number(eleve_id);
  const eleve = get(db, 'SELECT id, classe_id FROM eleves WHERE id = ?', eleveId);
  if (!eleve) throw new ErreurSaisie('Élève introuvable.');
  if (!Array.isArray(lignes)) throw new ErreurSaisie('Aucune note à enregistrer.');
  return transaction(db, () => {
    for (const ligne of lignes) {
      const evaluation = get(db, `
        SELECT id, bareme, classe_id
        FROM evaluations WHERE id = ?`, Number(ligne.evaluation_id));
      if (!evaluation) throw new ErreurSaisie('Évaluation introuvable.');
      if (evaluation.classe_id !== eleve.classe_id) {
        throw new ErreurSaisie('Cette évaluation ne concerne pas la classe de l’élève.');
      }
      if (periode && get(db, 'SELECT periode FROM evaluations WHERE id = ?', Number(ligne.evaluation_id)).periode !== periode) {
        continue;
      }
      const note = ligne.note === '' || ligne.note == null
        ? null
        : nombre(ligne.note, 'Note', { min: 0, max: evaluation.bareme });
      const appreciation = texte(ligne.appreciation, 'Appréciation', { max: 300 });
      const existante = get(db, 'SELECT id FROM notes WHERE evaluation_id = ? AND eleve_id = ?', evaluation.id, eleveId);
      if (existante) {
        update(db, 'notes', existante.id, { note, appreciation });
      } else {
        insert(db, 'notes', { evaluation_id: evaluation.id, eleve_id: eleveId, note, appreciation });
      }
    }
    return true;
  });
}

export const services = {
  'notes.evaluations.lister': listerEvaluations,
  'notes.evaluation.enregistrer': enregistrerEvaluation,
  'notes.notes.lire': lireNotes,
  'notes.notes.enregistrer': enregistrerNotes,
  'notes.evaluation.supprimer': supprimerEvaluation,
  'notes.bulletin': bulletin,
  'notes.eleve.bulletin': lireBulletinEleve,
  'notes.eleve.enregistrer': enregistrerBulletinEleve,
};
