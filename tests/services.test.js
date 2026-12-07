import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase, all, get } from '../electron/db/database.js';
import { appeler } from '../electron/services/index.js';
import { chargerDemo } from '../electron/services/demo.js';
import { verifierMotDePasse } from '../electron/services/securite.js';
import { moisScolaires } from '../electron/shared/constants.js';
import { enLettres } from '../src/lib/format.js';

function base() {
  const db = openDatabase(':memory:');
  appeler(db, 'parametres.enregistrer', { annee_scolaire: '2026-2027' });
  return db;
}

function petiteEcole() {
  const db = base();
  const maths = appeler(db, 'matieres.enregistrer', { nom: 'Mathématiques' });
  const classe = appeler(db, 'classes.enregistrer', {
    nom: '6ème A', niveau: '6e', frais_mensuel: 40000, frais_inscription: 20000,
  });
  const prof = appeler(db, 'professeurs.enregistrer', {
    nom: 'Rabe', type_contrat: 'vacataire', taux_horaire: 10000, matiere_ids: [maths],
  });
  const eleve = appeler(db, 'eleves.enregistrer', {
    nom: 'Rakoto', prenom: 'Aina', classe_id: classe, date_inscription: '2026-10-12', reduction: 25,
  });
  return { db, maths, classe, prof, eleve };
}

test('élèves : matricule automatique, doublon et saisie invalide refusés', () => {
  const { db, classe } = petiteEcole();
  appeler(db, 'eleves.enregistrer', { nom: 'Solo', classe_id: classe });
  const [a, b] = appeler(db, 'eleves.lister');
  assert.deepEqual([a.matricule, b.matricule].sort(), ['E26-0001', 'E26-0002']);
  assert.equal(a.nom, 'RAKOTO');
  assert.throws(() => appeler(db, 'eleves.enregistrer', { nom: 'X', matricule: 'E26-0001' }), /déjà attribué/);
  assert.throws(() => appeler(db, 'eleves.enregistrer', { nom: '  ' }), /obligatoire/);
  assert.throws(() => appeler(db, 'eleves.enregistrer', { nom: 'X', date_naissance: '2026-02-30' }), /date invalide/);
  assert.throws(() => appeler(db, 'classes.supprimer', { id: classe }), /contient encore/);
});

test('écolage : dû à partir de l’inscription, réduction, paiements partiels et arriérés', () => {
  const { db, eleve } = petiteEcole();
  const lire = () => appeler(db, 'ecolage.registre', { reference: '2026-11-27' }).lignes[0];
  let ligne = lire();
  assert.equal(ligne.mensualite, 30000);
  assert.equal(ligne.cases[0].etat, 'exempt'); // septembre, avant l'inscription
  assert.equal(ligne.cases[1].etat, 'impaye');
  assert.equal(ligne.cases[3].etat, 'a_venir');
  assert.equal(ligne.arriere, 20000 + 2 * 30000);

  const recu = appeler(db, 'ecolage.encaisser', {
    eleve_id: eleve,
    date_paiement: '2026-11-27',
    lignes: [{ mois: '2026-10', montant: 30000 }, { mois: '2026-11', montant: 10000 }],
  });
  assert.equal(recu, 'R2026-00001');
  assert.equal(appeler(db, 'ecolage.recu', { recu }).length, 2);
  ligne = lire();
  assert.equal(ligne.cases[1].etat, 'paye');
  assert.equal(ligne.cases[2].etat, 'partiel');
  assert.equal(ligne.arriere, 40000);
});

test('écolage : un trop-perçu annule tout le reçu', () => {
  const { db, eleve } = petiteEcole();
  assert.throws(() => appeler(db, 'ecolage.encaisser', {
    eleve_id: eleve,
    lignes: [{ mois: '2026-10', montant: 30000 }, { mois: '2026-11', montant: 30001 }],
  }), /dépasse le reste/);
  assert.equal(get(db, 'SELECT COUNT(*) AS n FROM paiements').n, 0);
});

test('notes : évaluations, saisie, barème, coefficients et bulletin', () => {
  const { db, maths, classe, eleve } = petiteEcole();
  const evaluation = appeler(db, 'notes.evaluation.enregistrer', {
    classe_id: classe,
    matiere_id: maths,
    nature: 'examen',
    periode: 'Trimestre 1',
    titre: 'Devoir surveillé',
    date_evaluation: '2026-11-20',
    bareme: 20,
    coefficient: 2,
  });
  assert.throws(() => appeler(db, 'notes.notes.enregistrer', {
    evaluation_id: evaluation,
    lignes: [{ eleve_id: eleve, note: 21 }],
  }), /Note.*entre/);

  appeler(db, 'notes.notes.enregistrer', {
    evaluation_id: evaluation,
    lignes: [{ eleve_id: eleve, note: 15, appreciation: 'Bon travail' }],
  });
  const saisie = appeler(db, 'notes.notes.lire', { evaluation_id: evaluation });
  assert.equal(saisie.eleves[0].note, 15);
  assert.equal(saisie.eleves[0].appreciation, 'Bon travail');

  const secondEleve = appeler(db, 'eleves.enregistrer', {
    nom: 'Andry', prenom: 'Soa', classe_id: classe, date_inscription: '2026-10-12',
  });
  appeler(db, 'notes.eleve.enregistrer', {
    eleve_id: secondEleve,
    periode: 'Trimestre 1',
    lignes: [{ evaluation_id: evaluation, note: 9 }],
  });
  const bulletin = appeler(db, 'notes.bulletin', { classe_id: classe, periode: 'Trimestre 1' });
  assert.equal(bulletin.matieres.length, 1);
  assert.deepEqual(bulletin.lignes.map((ligne) => ligne.moyenne_generale), [9, 15]);
  assert.equal(appeler(db, 'notes.evaluations.lister', { classe_id: classe })[0].notes_saisies, 2);
  const detail = appeler(db, 'notes.eleve.bulletin', { eleve_id: eleve, periode: 'Trimestre 1' });
  assert.equal(detail.evaluations.find((ligne) => !ligne.defaut).nature, 'examen');
});

test('bulletin : affiche les évaluations par défaut et les notes absentes', () => {
  const { db, maths, classe, eleve } = petiteEcole();
  appeler(db, 'programme.enregistrer', {
    classe_id: classe,
    lignes: [{ matiere_id: maths, heures: 5 }],
  });
  const evaluation = appeler(db, 'notes.evaluation.enregistrer', {
    classe_id: classe,
    matiere_id: maths,
    nature: 'evaluation',
    periode: 'Trimestre 1',
    titre: 'Contrôle',
    date_evaluation: '2026-11-21',
  });

  let bulletin = appeler(db, 'notes.bulletin', { classe_id: classe, periode: 'Trimestre 1' });
  assert.equal(bulletin.matieres[0].evaluations.length, 3);
  assert.deepEqual(bulletin.matieres[0].evaluations.map((colonne) => colonne.libelle), [
    'Évaluation 1', 'Évaluation 2', 'Examen',
  ]);
  assert.deepEqual(Object.values(bulletin.lignes[0].notes_evaluations), [null, null, null]);
  assert.equal(bulletin.lignes[0].moyenne_generale, null);

  appeler(db, 'notes.notes.enregistrer', {
    evaluation_id: evaluation,
    lignes: [{ eleve_id: eleve, note: 12 }],
  });
  bulletin = appeler(db, 'notes.bulletin', { classe_id: classe, periode: 'Trimestre 1' });
  assert.deepEqual(Object.values(bulletin.lignes[0].notes_evaluations), [12, null, null]);
});

test('bulletin élève : lecture et modification depuis la fiche élève', () => {
  const { db, maths, classe, eleve } = petiteEcole();
  const evaluation = appeler(db, 'notes.evaluation.enregistrer', {
    classe_id: classe,
    matiere_id: maths,
    periode: 'Trimestre 1',
    titre: 'Contrôle',
    date_evaluation: '2026-11-21',
    bareme: 20,
    coefficient: 1,
  });
  appeler(db, 'notes.eleve.enregistrer', {
    eleve_id: eleve,
    periode: 'Trimestre 1',
    lignes: [{ evaluation_id: evaluation, note: 12, appreciation: 'Peut mieux faire' }],
  });
  const bulletin = appeler(db, 'notes.eleve.bulletin', { eleve_id: eleve, periode: 'Trimestre 1' });
  const evaluationBulletin = bulletin.evaluations.find((ligne) => ligne.id === evaluation);
  assert.equal(evaluationBulletin.note, 12);
  assert.equal(evaluationBulletin.appreciation, 'Peut mieux faire');
  assert.deepEqual(bulletin.matieres[0].evaluations.map((ligne) => ligne.libelle), [
    'Évaluation 1', 'Évaluation 2', 'Examen',
  ]);
  assert.equal(bulletin.moyenne_generale, 12);

  appeler(db, 'notes.eleve.enregistrer', {
    eleve_id: eleve,
    periode: 'Trimestre 1',
    lignes: [{ evaluation_id: evaluation, note: 16, appreciation: 'Très bien' }],
  });
  const modifie = appeler(db, 'notes.eleve.bulletin', { eleve_id: eleve, periode: 'Trimestre 1' });
  const evaluationModifiee = modifie.evaluations.find((ligne) => ligne.id === evaluation);
  assert.equal(evaluationModifiee.note, 16);
  assert.equal(evaluationModifiee.appreciation, 'Très bien');
});

test('bulletin élève : enregistre une note dans une évaluation par défaut', () => {
  const { db, maths, classe, eleve } = petiteEcole();
  appeler(db, 'programme.enregistrer', {
    classe_id: classe,
    lignes: [{ matiere_id: maths, heures: 5 }],
  });
  let bulletin = appeler(db, 'notes.eleve.bulletin', { eleve_id: eleve, periode: 'Trimestre 1' });
  const evaluationDefaut = bulletin.evaluations.find((ligne) => ligne.libelle === 'Évaluation 1');
  assert.equal(evaluationDefaut.defaut, true);

  appeler(db, 'notes.eleve.enregistrer', {
    eleve_id: eleve,
    periode: 'Trimestre 1',
    lignes: bulletin.evaluations.map((ligne) => ({
      evaluation_id: ligne.id,
      defaut: ligne.defaut,
      matiere_id: ligne.matiere_id,
      nature: ligne.nature,
      slot_index: ligne.slot_index,
      note: ligne.slot_key === evaluationDefaut.slot_key ? 14 : '',
      appreciation: '',
    })),
  });
  bulletin = appeler(db, 'notes.eleve.bulletin', { eleve_id: eleve, periode: 'Trimestre 1' });
  assert.equal(bulletin.evaluations.find((ligne) => ligne.id != null).note, 14);
  assert.equal(get(db, 'SELECT COUNT(*) AS n FROM evaluations WHERE classe_id = ?', classe).n, 1);
});

test('salaires : vacataire calculé sur l’emploi du temps, fiche payée figée', () => {
  const { db, maths, classe, prof } = petiteEcole();
  appeler(db, 'parametres.enregistrer', { taux_cotisation: 2 });
  appeler(db, 'programme.enregistrer', { classe_id: classe, lignes: [{ matiere_id: maths, heures: 5 }] });
  appeler(db, 'edt.generer', { graine: 3 });
  assert.deepEqual(appeler(db, 'salaires.generer', { mois: '2026-11' }), { creees: 1, majs: 0 });
  let [fiche] = appeler(db, 'salaires.lister', { mois: '2026-11' });
  assert.equal(fiche.professeur_id, prof);
  assert.equal(fiche.heures, 20);
  assert.equal(fiche.base, 200000);
  assert.equal(fiche.net, 196000);
  appeler(db, 'salaires.modifier', { ...fiche, primes: 10000, retenues: 5000 });
  [fiche] = appeler(db, 'salaires.lister', { mois: '2026-11' });
  assert.equal(fiche.net, 200800);
  appeler(db, 'salaires.payer', { ids: [fiche.id], date_paiement: '2026-11-28' });
  assert.throws(() => appeler(db, 'salaires.modifier', fiche), /Annulez/);
  assert.deepEqual(appeler(db, 'salaires.generer', { mois: '2026-11', recalculer: true }), { creees: 0, majs: 0 });
  appeler(db, 'salaires.supprimer', { id: fiche.id });
  assert.equal(appeler(db, 'salaires.lister', { mois: '2026-11' }).length, 1);
});

test('fiche professeur : classes attribuées et historique de paie', () => {
  const { db, maths, classe, prof } = petiteEcole();
  appeler(db, 'programme.enregistrer', {
    classe_id: classe,
    lignes: [{ matiere_id: maths, heures: 5, professeur_id: prof }],
  });
  appeler(db, 'salaires.generer', { mois: '2026-11' });
  const details = appeler(db, 'professeurs.details', { id: prof });
  assert.deepEqual(details.classes.map(({ classe: nom, matiere }) => [nom, matiere]), [['6ème A', 'Mathématiques']]);
  assert.equal(details.historique[0].mois, '2026-11');
  assert.equal(details.historique[0].statut, 'en_attente');
});

function verifierEmploiDuTemps(db) {
  const p = appeler(db, 'parametres.lire');
  const seances = appeler(db, 'edt.lister');
  const indispos = new Set(all(db, 'SELECT * FROM professeur_indisponibilites')
    .map((i) => `${i.professeur_id}-${i.jour}-${i.creneau}`));
  const parJour = new Map();
  for (const s of seances) {
    assert.ok(!p.fermes.includes(`${s.jour}-${s.creneau}`), 'cours sur un créneau fermé');
    assert.ok(!indispos.has(`${s.professeur_id}-${s.jour}-${s.creneau}`), 'professeur indisponible');
    const cle = `${s.classe_id}-${s.matiere_id}-${s.jour}`;
    parJour.set(cle, (parJour.get(cle) ?? 0) + 1);
  }
  assert.ok(Math.max(...parJour.values()) <= 2, 'plus de 2 h d’une matière dans la journée');
  const occupations = seances.map((s) => `${s.professeur_id}-${s.jour}-${s.creneau}`);
  assert.equal(new Set(occupations).size, occupations.length, 'professeur en double');
  for (const g of all(db, 'SELECT * FROM programme')) {
    const n = seances.filter((s) => s.classe_id === g.classe_id && s.matiere_id === g.matiere_id).length;
    assert.ok(n <= g.heures, 'heures en trop');
  }
  return seances;
}

test('démonstration : emploi du temps complet et sans conflit', () => {
  const db = openDatabase(':memory:');
  const bilan = appeler(db, 'demo.charger');
  assert.equal(bilan.places, bilan.demandes, JSON.stringify(bilan.nonPlaces));
  assert.equal(verifierEmploiDuTemps(db).length, bilan.demandes);
  for (const graine of [11, 222, 3333]) {
    const r = appeler(db, 'edt.generer', { graine });
    assert.equal(r.places, r.demandes, `graine ${graine} : ${JSON.stringify(r.nonPlaces)}`);
    verifierEmploiDuTemps(db);
  }
  const tableau = appeler(db, 'tableau.lire');
  assert.equal(tableau.eleves.total, 440);
  assert.equal(tableau.cours_non_places, 0);
  assert.throws(() => appeler(db, 'demo.charger'), /base vide/);
});

test('démonstration ajoutée à une base déjà remplie : les saisies sont conservées', () => {
  const { db, classe, eleve } = petiteEcole();
  appeler(db, 'classes.enregistrer', { id: classe, nom: '6eme', niveau: '6e', frais_mensuel: 40000, frais_inscription: 20000 });
  appeler(db, 'parametres.enregistrer', { etablissement: 'Mon lycée', proviseur: 'M. Test' });
  appeler(db, 'ecolage.encaisser', { eleve_id: eleve, lignes: [{ mois: 'inscription', montant: 20000 }] });
  const avant = get(db, 'SELECT * FROM eleves WHERE id = ?', eleve);
  chargerDemo(db, { completer: true });
  assert.deepEqual(get(db, 'SELECT * FROM eleves WHERE id = ?', eleve), avant);
  assert.equal(appeler(db, 'parametres.lire').etablissement, 'Mon lycée');
  assert.ok(appeler(db, 'publications.lister').every((p) => p.auteur === 'M. Test'));
  // Aucun numéro de reçu n'est partagé entre deux élèves.
  assert.equal(all(db, 'SELECT recu FROM paiements GROUP BY recu HAVING COUNT(DISTINCT eleve_id) > 1').length, 0);
  assert.equal(all(db, `SELECT 1 FROM paiements p GROUP BY eleve_id, mois, annee HAVING COUNT(*) > 1`).length, 0);
  assert.throws(() => chargerDemo(db, { completer: true }), /existent déjà/);
});

test('emploi du temps : cours verrouillé conservé, conflit refusé, échange de deux cours', () => {
  const db = openDatabase(':memory:');
  appeler(db, 'demo.charger');
  const [premier] = appeler(db, 'edt.lister');
  appeler(db, 'edt.enregistrer', { ...premier, verrouille: 1 });
  appeler(db, 'edt.generer', { graine: 99 });
  const apres = appeler(db, 'edt.lister');
  const garde = apres.find((s) => s.classe_id === premier.classe_id && s.jour === premier.jour && s.creneau === premier.creneau);
  assert.equal(garde.matiere_id, premier.matiere_id);
  assert.equal(garde.verrouille, 1);

  const autreClasse = apres.find((s) => s.classe_id !== garde.classe_id);
  assert.throws(() => appeler(db, 'edt.enregistrer', {
    ...garde, classe_id: autreClasse.classe_id, jour: garde.jour, creneau: garde.creneau,
  }), /a déjà cours|pas disponible/);

  // Échange entre deux cours du même professeur et de la même classe : toujours permis.
  const paire = apres.flatMap((a) => apres.filter((b) => a.id < b.id && a.classe_id === b.classe_id
    && a.professeur_id === b.professeur_id).map((b) => [a, b]))[0];
  appeler(db, 'edt.deplacer', { id: paire[0].id, jour: paire[1].jour, creneau: paire[1].creneau });
  assert.equal(appeler(db, 'edt.lister').length, apres.length);
});

test('emploi du temps : signale les heures impossibles à placer', () => {
  const { db, maths, classe } = petiteEcole();
  const sans = appeler(db, 'matieres.enregistrer', { nom: 'Latin' });
  appeler(db, 'programme.enregistrer', {
    classe_id: classe,
    lignes: [{ matiere_id: maths, heures: 4 }, { matiere_id: sans, heures: 2 }],
  });
  const r = appeler(db, 'edt.generer', { graine: 1 });
  assert.equal(r.places, 4);
  assert.equal(r.nonPlaces[0].matiere, 'Latin');
  assert.match(r.nonPlaces[0].motif, /Aucun professeur/);
});

test('agenda, paramètres et mot de passe', () => {
  const db = base();
  assert.throws(() => appeler(db, 'agenda.enregistrer', { titre: 'X', date_debut: '2026-12-02', date_fin: '2026-12-01' }), /précède/);
  assert.throws(() => appeler(db, 'parametres.enregistrer', { creneaux: [{ debut: '09:00', fin: '08:00' }] }), /Créneau 1/);
  assert.throws(() => appeler(db, 'parametres.enregistrer', { annee_scolaire: '2026-2028' }), /format/);
  appeler(db, 'securite.definir', { nouveau: 'secret-123' });
  assert.equal(verifierMotDePasse(db, 'faux'), false);
  assert.equal(verifierMotDePasse(db, 'secret-123'), true);
  assert.ok(!('securite' in appeler(db, 'parametres.lire')));
  assert.throws(() => appeler(db, 'securite.definir', { actuel: 'faux', nouveau: '' }), /incorrect/);
});

test('mois scolaires et montants en lettres', () => {
  const mois = moisScolaires('2026-2027', 10, 4);
  assert.deepEqual(mois, ['2026-10', '2026-11', '2026-12', '2027-01']);
  assert.equal(enLettres(80), 'quatre-vingts');
  assert.equal(enLettres(71), 'soixante et onze');
  assert.equal(enLettres(200000), 'deux cent mille');
  assert.equal(enLettres(1281500), 'un million deux cent quatre-vingt-un mille cinq cents');
});
