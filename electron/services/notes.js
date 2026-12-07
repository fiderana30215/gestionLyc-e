// Gestion des évaluations, notes et moyennes des élèves.
import { all, get, insert, update, run, transaction } from '../db/database.js';
import { ErreurSaisie, texte, date, parmi } from './validation.js';
import { aujourdHui } from '../shared/constants.js';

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
  const classeId = Number(classe_id);
  const eleves = all(db, `
    SELECT id, matricule, nom, prenom
    FROM eleves
    WHERE classe_id = ? AND statut = 'inscrit'
    ORDER BY nom COLLATE NOCASE, prenom COLLATE NOCASE`, classeId);
  const matieres = all(db, `
    SELECT m.id, m.nom
    FROM matieres m
    WHERE EXISTS (
      SELECT 1 FROM programme p WHERE p.classe_id = ? AND p.matiere_id = m.id
    ) OR EXISTS (
      SELECT 1 FROM evaluations e WHERE e.classe_id = ? AND e.periode = ? AND e.matiere_id = m.id
    )
    ORDER BY m.nom COLLATE NOCASE`, classeId, classeId, periode);
  const evaluations = all(db, `
    SELECT id, matiere_id, nature, titre, date_evaluation, bareme, coefficient
    FROM evaluations
    WHERE classe_id = ? AND periode = ?
    ORDER BY date_evaluation, id`, classeId, periode);
  const evaluationsParMatiere = new Map(matieres.map((matiere) => [matiere.id, []]));
  for (const evaluation of evaluations) {
    evaluationsParMatiere.get(evaluation.matiere_id)?.push(evaluation);
  }
  const colonnesEvaluations = new Map();
  for (const matiere of matieres) {
    const evaluationsMatiere = evaluationsParMatiere.get(matiere.id);
    const colonnes = [];
    for (const [nature, minimum, libelle] of [
      ['evaluation', 2, 'Évaluation'],
      ['examen', 1, 'Examen'],
    ]) {
      const existantes = evaluationsMatiere.filter((e) => e.nature === nature);
      const nombre = Math.max(existantes.length, periode === 'Annuel' ? 0 : minimum);
      for (let index = 0; index < nombre; index += 1) {
        const evaluation = existantes[index];
        colonnes.push({
          cle: evaluation ? `evaluation-${evaluation.id}` : `defaut-${matiere.id}-${nature}-${index + 1}`,
          libelle: `${libelle}${nature === 'evaluation' ? ` ${index + 1}` : existantes.length > 1 ? ` ${index + 1}` : ''}`,
          evaluation,
        });
      }
    }
    colonnesEvaluations.set(matiere.id, colonnes);
    matiere.evaluations = colonnes.map(({ cle, libelle }) => ({ cle, libelle }));
  }
  const notesSaisies = new Map();
  for (const note of all(db, `
    SELECT n.evaluation_id, n.eleve_id, n.note
    FROM notes n
    JOIN evaluations e ON e.id = n.evaluation_id
    WHERE e.classe_id = ? AND e.periode = ? AND n.note IS NOT NULL`, classeId, periode)) {
    notesSaisies.set(`${note.eleve_id}-${note.evaluation_id}`, note.note);
  }

  const lignes = eleves.map((eleve) => {
    let totalPondere = 0;
    let totalCoefficients = 0;
    const moyennes = matieres.map((matiere) => {
      const notes = evaluationsParMatiere.get(matiere.id)
        .filter((evaluation) => notesSaisies.has(`${eleve.id}-${evaluation.id}`))
        .map((evaluation) => ({
          note: notesSaisies.get(`${eleve.id}-${evaluation.id}`),
          bareme: evaluation.bareme,
          coefficient: evaluation.coefficient,
        }));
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
    const notes_evaluations = {};
    for (const matiere of matieres) {
      for (const colonne of colonnesEvaluations.get(matiere.id)) {
        const evaluation = colonne.evaluation;
        const note = evaluation ? notesSaisies.get(`${eleve.id}-${evaluation.id}`) : null;
        notes_evaluations[colonne.cle] = note == null ? null : note * 20 / evaluation.bareme;
      }
    }
    return {
      ...eleve,
      moyennes,
      notes_evaluations,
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

  const matieres = all(db, `
    SELECT m.id AS matiere_id, m.nom AS matiere
    FROM matieres m
    WHERE EXISTS (
      SELECT 1 FROM programme p WHERE p.classe_id = ? AND p.matiere_id = m.id
    ) OR EXISTS (
      SELECT 1 FROM evaluations e
      WHERE e.classe_id = ? AND e.matiere_id = m.id ${periode ? 'AND e.periode = ?' : ''}
    )
    ORDER BY m.nom COLLATE NOCASE`,
  ...[eleve.classe_id, eleve.classe_id, ...(periode ? [periode] : [])]);
  const clauses = ['e.classe_id = ?'];
  const params = [eleve.classe_id];
  if (periode) {
    clauses.push('e.periode = ?');
    params.push(periode);
  }
  const existantes = all(db, `
    SELECT e.id, e.nature, e.periode, e.titre, e.date_evaluation, e.bareme, e.coefficient,
           m.id AS matiere_id, m.nom AS matiere,
           n.note, n.appreciation
    FROM evaluations e
    JOIN matieres m ON m.id = e.matiere_id
    LEFT JOIN notes n ON n.evaluation_id = e.id AND n.eleve_id = ?
    WHERE ${clauses.join(' AND ')}
    ORDER BY m.nom COLLATE NOCASE, e.date_evaluation, e.id`,
  eleveId, ...params);

  const parMatiere = new Map(matieres.map((matiere) => [matiere.matiere_id, []]));
  for (const evaluation of existantes) {
    parMatiere.get(evaluation.matiere_id)?.push(evaluation);
  }
  const evaluations = [];
  for (const matiere of matieres) {
    const parNature = parMatiere.get(matiere.matiere_id);
    for (const [nature, minimum, libelle] of [
      ['evaluation', 2, 'Évaluation'],
      ['examen', 1, 'Examen'],
    ]) {
      const existantesNature = parNature.filter((evaluation) => evaluation.nature === nature);
      const nombre = Math.max(existantesNature.length, periode && periode !== 'Annuel' ? minimum : 0);
      for (let index = 0; index < nombre; index += 1) {
        const evaluation = existantesNature[index];
        const slot = {
          ...(evaluation ?? {}),
          id: evaluation?.id ?? null,
          matiere_id: matiere.matiere_id,
          matiere: matiere.matiere,
          nature,
          periode,
          bareme: evaluation?.bareme ?? 20,
          coefficient: evaluation?.coefficient ?? 1,
          note: evaluation?.note ?? null,
          appreciation: evaluation?.appreciation ?? '',
          slot_key: evaluation ? `evaluation-${evaluation.id}` : `defaut-${matiere.matiere_id}-${nature}-${index + 1}`,
          slot_index: index + 1,
          defaut: !evaluation,
          libelle: `${libelle}${nature === 'evaluation' ? ` ${index + 1}` : existantesNature.length > 1 ? ` ${index + 1}` : ''}`,
        };
        evaluations.push(slot);
      }
    }
  }
  const parMatiereBulletin = new Map(matieres.map((matiere) => [
    matiere.matiere_id,
    { ...matiere, evaluations: evaluations.filter((evaluation) => evaluation.matiere_id === matiere.matiere_id) },
  ]));
  let totalPondere = 0;
  let totalCoefficients = 0;
  const matieresBulletin = [...parMatiereBulletin.values()].map((matiere) => {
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
    matieres: matieresBulletin,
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
      const appreciation = texte(ligne.appreciation, 'Appréciation', { max: 300 });
      let evaluation;
      if (ligne.defaut) {
        if (!periode || !PERIODES.includes(periode) || periode === 'Annuel') continue;
        const matiereId = Number(ligne.matiere_id);
        const matiere = get(db, `SELECT id FROM matieres m
          WHERE m.id = ? AND (
            EXISTS (SELECT 1 FROM programme p WHERE p.classe_id = ? AND p.matiere_id = m.id)
            OR EXISTS (SELECT 1 FROM evaluations e WHERE e.classe_id = ? AND e.matiere_id = m.id)
          )`, matiereId, eleve.classe_id, eleve.classe_id);
        if (!matiere) throw new ErreurSaisie('Cette matière ne concerne pas la classe de l’élève.');
        const nature = parmi(ligne.nature, ['evaluation', 'examen'], 'Nature');
        const index = Number(ligne.slot_index);
        if (!Number.isInteger(index) || index < 1 || index > 20) {
          throw new ErreurSaisie('Évaluation invalide.');
        }
        const titre = nature === 'examen' ? (index === 1 ? 'Examen' : `Examen ${index}`)
          : `Évaluation ${index}`;
        evaluation = get(db, `
          SELECT id, bareme, classe_id FROM evaluations
          WHERE classe_id = ? AND matiere_id = ? AND periode = ? AND nature = ? AND titre = ?`,
        eleve.classe_id, matiereId, periode, nature, titre);
        const noteSaisie = ligne.note !== '' && ligne.note != null;
        if (!evaluation && !noteSaisie && !appreciation) continue;
        if (!evaluation) {
          const evaluationId = insert(db, 'evaluations', {
            classe_id: eleve.classe_id,
            matiere_id: matiereId,
            nature,
            periode,
            titre,
            date_evaluation: aujourdHui(),
            bareme: 20,
            coefficient: 1,
          });
          evaluation = { id: evaluationId, bareme: 20, classe_id: eleve.classe_id };
        }
      } else {
        evaluation = get(db, `
          SELECT id, bareme, classe_id
          FROM evaluations WHERE id = ?`, Number(ligne.evaluation_id));
        if (!evaluation) throw new ErreurSaisie('Évaluation introuvable.');
        if (evaluation.classe_id !== eleve.classe_id) {
          throw new ErreurSaisie('Cette évaluation ne concerne pas la classe de l’élève.');
        }
        if (periode && get(db, 'SELECT periode FROM evaluations WHERE id = ?', Number(ligne.evaluation_id)).periode !== periode) {
          continue;
        }
      }
      const note = ligne.note === '' || ligne.note == null
        ? null
        : nombre(ligne.note, 'Note', { min: 0, max: evaluation.bareme });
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
