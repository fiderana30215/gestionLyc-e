// Grand jeu de données fictives pour découvrir ou présenter l'application.
import { all, get, insert, transaction } from '../db/database.js';
import { ErreurSaisie } from './validation.js';
import { aujourdHui, moisScolaires } from '../shared/constants.js';
import { lireParametres, ecrire } from './parametres.js';
import { services as scolarite } from './scolarite.js';
import { services as finances, montantDu } from './finances.js';
import { services as planning } from './planning.js';

const MATIERES = [
  ['Mathématiques', 'MATH', '#2457a6'], ['Français', 'FR', '#c2412d'], ['Malagasy', 'MLG', '#2e7d5b'],
  ['Anglais', 'ANG', '#8a4f9e'], ['Histoire-Géographie', 'HG', '#b7791f'], ['SVT', 'SVT', '#4d7c0f'],
  ['Physique-Chimie', 'PC', '#0f7c8c'], ['EPS', 'EPS', '#d6568b'], ['Philosophie', 'PHILO', '#5b4b8a'],
  ['Informatique', 'INFO', '#475569'],
];

// Heures par semaine, dans l'ordre des matières ci-dessus.
const PROGRAMMES = {
  college: [5, 5, 3, 3, 3, 2, 2, 2, 0, 1],
  seconde: [5, 4, 2, 3, 3, 3, 4, 2, 0, 1],
  litteraire: [3, 5, 4, 4, 4, 2, 2, 2, 4, 0],
  scientifique: [5, 3, 2, 3, 2, 5, 5, 2, 3, 0],
};

// [nom, niveau, série, salle, écolage, inscription, programme, effectif, année de naissance = rentrée − n]
const CLASSES = [
  ['6ème A', '6e', null, 'Salle 01', 40000, 30000, 'college', 34, 11],
  ['6ème B', '6e', null, 'Salle 02', 40000, 30000, 'college', 32, 11],
  ['6ème C', '6e', null, 'Salle 03', 40000, 30000, 'college', 30, 11],
  ['5ème A', '5e', null, 'Salle 04', 42000, 30000, 'college', 33, 12],
  ['5ème B', '5e', null, 'Salle 05', 42000, 30000, 'college', 31, 12],
  ['4ème A', '4e', null, 'Salle 06', 45000, 35000, 'college', 30, 13],
  ['4ème B', '4e', null, 'Salle 07', 45000, 35000, 'college', 29, 13],
  ['3ème A', '3e', null, 'Salle 08', 50000, 35000, 'college', 32, 14],
  ['3ème B', '3e', null, 'Salle 09', 50000, 35000, 'college', 30, 14],
  ['2nde A', '2nde', null, 'Salle 11', 60000, 40000, 'seconde', 31, 15],
  ['2nde B', '2nde', null, 'Salle 12', 60000, 40000, 'seconde', 28, 15],
  ['1ère A', '1ere', 'A', 'Salle 13', 65000, 45000, 'litteraire', 27, 16],
  ['1ère D', '1ere', 'D', 'Salle 14', 65000, 45000, 'scientifique', 29, 16],
  ['Terminale A', 'Tle', 'A', 'Salle 15', 75000, 50000, 'litteraire', 26, 17],
  ['Terminale D', 'Tle', 'D', 'Salle 16', 75000, 50000, 'scientifique', 28, 17],
];

// [nom, prénom, sexe, indices des matières, contrat, salaire mensuel ou taux horaire]
const PROFS = [
  ['RAKOTOMALALA', 'Hery', 'M', [0], 'permanent', 850000],
  ['RASOANAIVO', 'Lalaina', 'F', [0], 'permanent', 800000],
  ['RAZANAKOTO', 'Mamitiana', 'M', [0], 'permanent', 780000],
  ['ANDRIAMIHAJA', 'Rindra', 'F', [0, 9], 'permanent', 760000],
  ['ANDRIAMANANA', 'Voahirana', 'F', [1], 'permanent', 780000],
  ['RAZAFINDRAKOTO', 'Tojo', 'M', [1], 'permanent', 760000],
  ['RAKOTONIRINA', 'Hanitra', 'F', [1], 'permanent', 740000],
  ['RAMAMONJISOA', 'Bodo', 'F', [1, 8], 'permanent', 750000],
  ['RABEARISOA', 'Fanja', 'F', [2], 'permanent', 700000],
  ['RAVONIARISOA', 'Landy', 'F', [2], 'permanent', 690000],
  ['RANDRIAMAMPIONONA', 'Faly', 'M', [2], 'vacataire', 8000],
  ['RANDRIANARISOA', 'Mamy', 'M', [3], 'permanent', 760000],
  ['RAMANANTSOA', 'Miora', 'F', [3], 'permanent', 720000],
  ['RAKOTOVAO', 'Dina', 'M', [3], 'vacataire', 9000],
  ['RAHARIMALALA', 'Noro', 'F', [4], 'permanent', 720000],
  ['RAJAONARISON', 'Eric', 'M', [4], 'permanent', 730000],
  ['RASOLOFOMANANA', 'Haja', 'M', [4], 'vacataire', 8500],
  ['RAKOTOARISOA', 'Njaka', 'M', [5], 'permanent', 770000],
  ['RAZAIARIMANANA', 'Sahondra', 'F', [5], 'permanent', 750000],
  ['ANDRIANARIVELO', 'Mialy', 'F', [5], 'vacataire', 9500],
  ['ANDRIANTSOA', 'Solofo', 'M', [6], 'permanent', 790000],
  ['RATSIMBA', 'Andry', 'M', [6], 'permanent', 780000],
  ['RAKOTONDRABE', 'Zo', 'M', [6], 'vacataire', 10000],
  ['RAVELOJAONA', 'Tahina', 'M', [7], 'vacataire', 8000],
  ['RAZAFIMAHATRATRA', 'Onja', 'F', [7], 'vacataire', 8000],
  ['ANDRIAMBELOSON', 'Jean Claude', 'M', [8], 'permanent', 820000],
  ['RAHERINIAINA', 'Tsiry', 'M', [9], 'vacataire', 9000],
];

const NOMS = [
  'ANDRIAMAMPIANINA', 'ANDRIANAIVO', 'ANDRIANINA', 'ANDRIAMBOLOLONA', 'ANDRIANJAFY', 'NIRINA', 'RABE', 'RABEMANANJARA',
  'RAFANOMEZANTSOA', 'RAHARISON', 'RAHARIJAONA', 'RAJAONA', 'RAJOELINA', 'RAKOTO', 'RAKOTOMANGA', 'RAKOTONDRAZAKA',
  'RAKOTOZAFY', 'RAMAROSON', 'RAMAHEFARISON', 'RAMBELOSON', 'RANAIVOSON', 'RANDRIA', 'RANDRIAMANANTENA', 'RANDRIANASOLO',
  'RANJALAHY', 'RASAMOELINA', 'RASOA', 'RASOLONDRAIBE', 'RASOANIRINA', 'RATOVO', 'RATOVONIRINA', 'RAVELO',
  'RAVELOSON', 'RAVOAVY', 'RAZAFY', 'RAZAFIMANDIMBY', 'RAZAFINIMANANA', 'RAZANADRAKOTO', 'RAZANAMPARANY', 'SOLOFONIRINA',
];
const GARCONS = [
  'Toky', 'Fetra', 'Rivo', 'Hasina', 'Mahery', 'Aina', 'Santatra', 'Jean Michel', 'Tsiory', 'Nomena', 'Fitahiana', 'Rado',
  'Tiavina', 'Lova', 'Herizo', 'Mandresy', 'Sitraka', 'Kanto', 'Nantenaina', 'Jean Paul', 'Mickaël', 'Anjara Tantely',
  'Henintsoa', 'Ny Aina', 'Valisoa', 'Safidy', 'Tojonirina', 'Faniry',
];
const FILLES = [
  'Fitia', 'Mialy', 'Sarobidy', 'Haingo', 'Anjara', 'Felana', 'Marie Claire', 'Tiana', 'Ravaka', 'Onja', 'Hasimbola',
  'Miora', 'Nirina', 'Voahangy', 'Tahiry', 'Vola', 'Rojo', 'Ando', 'Sandra', 'Natacha', 'Hortensia', 'Finaritra',
  'Fanilo', 'Mendrika', 'Antsa', 'Tsanta', 'Lalaina', 'Marie Ange',
];
const QUARTIERS = [
  'Andrefatsena', 'Mahazoarivo', 'Antsenakely', 'Ambohimena', 'Tsarasaotra', 'Avaratsena', 'Vatofotsy',
  'Mahafaly', 'Ambavahadimangatsiaka', 'Ampatana', 'Ivory', 'Sahanivotry',
];
const NAISSANCES = ['Antsirabe', 'Antsirabe', 'Antsirabe', 'Antsirabe', 'Antananarivo', 'Ambositra', 'Betafo', 'Fianarantsoa', 'Toamasina', 'Ambatolampy'];

const CLE_EXISTANTE = 'Les données de démonstration ne peuvent être chargées que dans une base vide.';

/** Suite pseudo-aléatoire fixe : la démonstration est la même à chaque chargement. */
function generateur(graine) {
  let etat = graine;
  const suivant = () => {
    etat = (etat * 48271) % 2147483647;
    return etat / 2147483647;
  };
  return {
    suivant,
    entre: (min, max) => min + Math.floor(suivant() * (max - min + 1)),
    parmi: (liste) => liste[Math.floor(suivant() * liste.length)],
    chance: (probabilite) => suivant() < probabilite,
  };
}

const deux = (n) => String(n).padStart(2, '0');

function decaler(jour, jours) {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

function creerClassesEtProfesseurs(db, hasard, anneeDebut) {
  const existantes = all(db, 'SELECT id, nom FROM matieres');
  const matieres = MATIERES.map(([nom, code, couleur]) => existantes.find((m) => m.nom.toLowerCase() === nom.toLowerCase())?.id
    ?? scolarite['matieres.enregistrer'](db, { nom, code, couleur }));

  for (const [i, [nom, prenom, sexe, indices, contrat, montant]] of PROFS.entries()) {
    const permanent = contrat === 'permanent';
    const mode = ['Virement', 'Mobile Money', 'Espèces'][i % 3];
    scolarite['professeurs.enregistrer'](db, {
      nom, prenom, sexe,
      type_contrat: contrat,
      salaire_base: permanent ? montant : 0,
      taux_horaire: permanent ? 0 : montant,
      heures_max: permanent ? 24 : 18,
      date_naissance: `${hasard.entre(1970, 1997)}-${deux(hasard.entre(1, 12))}-${deux(hasard.entre(1, 28))}`,
      date_embauche: `${anneeDebut - hasard.entre(1, 12)}-09-01`,
      cin: `${hasard.entre(100, 999)} 000 ${hasard.entre(100, 999)} ${hasard.entre(100, 999)}`,
      telephone: `032 00 ${hasard.entre(100, 999)} ${hasard.entre(10, 99)}`,
      email: `${prenom.split(' ')[0]}.${nom}@exemple.mg`.toLowerCase(),
      adresse: `${hasard.parmi(QUARTIERS)}, Antsirabe`,
      mode_paiement: mode,
      compte: mode === 'Espèces' ? '' : mode === 'Virement' ? `00005 00001 ${hasard.entre(10000000, 99999999)}` : `034 00 ${hasard.entre(100, 999)} ${hasard.entre(10, 99)}`,
      matiere_ids: indices.map((j) => matieres[j]),
      // Les vacataires ne sont pas libres une partie de la semaine.
      indisponibilites: permanent ? [] : [[0, 1], [4, 3]][i % 2].flatMap((j) => (j === 0 || j === 4 ? [`${j}-0`, `${j}-1`] : [`${j}-5`, `${j}-6`])),
    });
  }

  return CLASSES.map(([nom, niveau, serie, salle, mensuel, inscription, type, effectif, age]) => {
    const id = scolarite['classes.enregistrer'](db, {
      nom, niveau, serie, salle, frais_mensuel: mensuel, frais_inscription: inscription,
    });
    scolarite['programme.enregistrer'](db, {
      classe_id: id,
      lignes: PROGRAMMES[type]
        .map((heures, i) => ({ matiere_id: matieres[i], heures }))
        .filter((l) => l.heures > 0),
    });
    return { id, mensuel, inscription, effectif, age };
  });
}

function creerEleves(db, hasard, classes, anneeDebut, rentree) {
  const eleves = [];
  const noms = new Set();
  for (const classe of classes) {
    for (let i = 0; i < classe.effectif; i += 1) {
      const sexe = hasard.chance(0.52) ? 'F' : 'M';
      let nom;
      let prenom;
      do {
        nom = hasard.parmi(NOMS);
        prenom = hasard.parmi(sexe === 'F' ? FILLES : GARCONS);
      } while (noms.has(`${nom} ${prenom}`));
      noms.add(`${nom} ${prenom}`);
      const pere = `${nom} ${hasard.parmi(GARCONS)}`;
      const mere = `${hasard.parmi(NOMS)} ${hasard.parmi(FILLES)}`;
      const tirage = hasard.suivant();
      const statut = tirage < 0.008 ? 'parti' : tirage < 0.011 ? 'exclu' : 'inscrit';
      const tardif = hasard.chance(0.03);
      const inscription = tardif ? decaler(rentree, hasard.entre(32, 45)) : rentree;
      const reduction = hasard.chance(0.04) ? 50 : hasard.chance(0.05) ? 25 : 0;
      const id = scolarite['eleves.enregistrer'](db, {
        nom,
        prenom,
        sexe,
        date_naissance: `${anneeDebut - classe.age - (hasard.chance(0.15) ? 1 : 0)}-${deux(hasard.entre(1, 12))}-${deux(hasard.entre(1, 28))}`,
        lieu_naissance: hasard.parmi(NAISSANCES),
        adresse: `Lot ${hasard.entre(1, 240)} ${hasard.parmi(['A', 'B', 'C', 'F', 'H'])} ${hasard.parmi(QUARTIERS)}, Antsirabe`,
        classe_id: classe.id,
        nom_pere: pere,
        nom_mere: mere,
        tuteur: hasard.chance(0.65) ? pere : mere,
        telephone_tuteur: `${hasard.parmi(['032', '033', '034', '038'])} 00 ${hasard.entre(100, 999)} ${hasard.entre(10, 99)}`,
        date_inscription: inscription > aujourdHui() ? rentree : inscription,
        statut,
        reduction,
        observations: reduction ? 'Réduction accordée sur l’écolage.'
          : i === 0 ? 'Délégué de classe.'
            : hasard.chance(0.04) ? hasard.parmi(['Transfert d’un autre établissement.', 'Porte des lunettes, à placer devant.', 'Allergie signalée par la famille.', 'Excellents résultats l’an passé.']) : '',
      });
      eleves.push({
        id,
        statut,
        entree: (inscription > aujourdHui() ? rentree : inscription).slice(0, 7),
        mensualite: montantDu(classe.mensuel, reduction),
        inscription: classe.inscription,
      });
    }
  }
  return eleves;
}

/** Paiements : la plupart des familles sont à jour, certaines en avance ou en retard. */
function creerPaiements(db, hasard, eleves, parametres) {
  const aujourdhui = aujourdHui();
  const courant = aujourdhui.slice(0, 7);
  const { annee_scolaire: annee, mois_debut: debut, nombre_mois: nombre } = parametres;
  const mois = moisScolaires(annee, debut, nombre);
  const borner = (jour) => (jour > aujourdhui ? aujourdhui : jour);
  const recus = [];

  for (const eleve of eleves) {
    if (eleve.statut !== 'inscrit') continue;
    const dus = mois.filter((m) => m >= eleve.entree && m <= courant);
    const profil = hasard.suivant();
    let regles = dus;
    let partiel = null;
    if (profil < 0.02) regles = [];
    else if (profil < 0.09) regles = dus.slice(0, -2);
    else if (profil < 0.20) regles = dus.slice(0, -1);
    else if (profil < 0.25) {
      regles = dus.slice(0, -1);
      partiel = dus.at(-1);
    } else if (profil > 0.92) {
      const suivant = mois.find((m) => m > courant);
      if (suivant) regles = [...dus, suivant];
    }
    const mode = () => {
      const t = hasard.suivant();
      return t < 0.55 ? 'Espèces' : t < 0.85 ? 'Mobile Money' : t < 0.95 ? 'Virement' : 'Chèque';
    };
    const jourDuMois = (m) => borner(m > courant ? decaler(aujourdhui, -hasard.entre(0, 6)) : `${m}-${deux(hasard.entre(2, 26))}`);

    // L'inscription et le premier mois sont souvent réglés ensemble.
    const premier = { jour: borner(decaler(`${eleve.entree}-01`, hasard.entre(-6, 4))), mode: mode(), lignes: [['inscription', eleve.inscription]] };
    const siens = [premier];
    for (const [i, m] of regles.entries()) {
      if (i === 0 && hasard.chance(0.6)) premier.lignes.push([m, eleve.mensualite]);
      else siens.push({ jour: jourDuMois(m), mode: mode(), lignes: [[m, eleve.mensualite]] });
    }
    if (partiel) {
      siens.push({ jour: jourDuMois(partiel), mode: mode(), lignes: [[partiel, Math.round(eleve.mensualite / 2000) * 1000]] });
    }
    recus.push(...siens.map((r) => ({ ...r, eleve: eleve.id })));
  }

  // Numéros de reçu dans l'ordre des dates, à la suite de ceux qui existent déjà.
  recus.sort((a, b) => a.jour.localeCompare(b.jour));
  const numeros = new Map();
  for (const { recu } of all(db, 'SELECT DISTINCT recu FROM paiements')) {
    const [prefixe, n] = recu.split('-');
    numeros.set(prefixe, Math.max(numeros.get(prefixe) ?? 0, Number(n)));
  }
  for (const r of recus) {
    const lignes = r.lignes.filter(([, montant]) => montant > 0);
    if (!lignes.length) continue;
    const prefixe = `R${r.jour.slice(0, 4)}`;
    numeros.set(prefixe, (numeros.get(prefixe) ?? 0) + 1);
    const recu = `${prefixe}-${String(numeros.get(prefixe)).padStart(5, '0')}`;
    for (const [m, montant] of lignes) {
      insert(db, 'paiements', {
        eleve_id: r.eleve, annee, mois: m, montant, date_paiement: r.jour, mode: r.mode, recu, note: null,
      });
    }
  }
}

function creerAgenda(db, a) {
  const b = a + 1;
  const evenements = [
    ['Prérentrée des professeurs', 'reunion', `${a}-09-03`, `${a}-09-04`, 'Salle des professeurs', 'Professeurs'],
    ['Rentrée scolaire', 'rentree', `${a}-09-07`, `${a}-09-07`, 'Cour d’honneur', 'Tous'],
    ['Élection des délégués de classe', 'activite', `${a}-09-25`, `${a}-09-25`, null, 'Élèves'],
    ['Réunion des parents d’élèves', 'reunion', `${a}-10-03`, `${a}-10-03`, 'Grande salle', 'Parents'],
    ['Journée mondiale des enseignants', 'activite', `${a}-10-05`, `${a}-10-05`, null, 'Professeurs'],
    ['Devoirs communs', 'examen', `${a}-10-19`, `${a}-10-23`, null, 'Élèves'],
    ['Congé de la Toussaint', 'vacances', `${a}-10-31`, `${a}-11-08`, null, 'Tous'],
    ['Réunion pédagogique', 'reunion', `${a}-11-20`, `${a}-11-20`, 'Salle des professeurs', 'Professeurs'],
    ['Examens du 1er trimestre', 'examen', `${a}-11-30`, `${a}-12-04`, null, 'Élèves'],
    ['Conseils de classe du 1er trimestre', 'conseil', `${a}-12-10`, `${a}-12-11`, 'Salle de réunion', 'Professeurs'],
    ['Remise des bulletins aux parents', 'reunion', `${a}-12-18`, `${a}-12-18`, 'Salles de classe', 'Parents'],
    ['Fête de Noël de l’établissement', 'activite', `${a}-12-18`, `${a}-12-18`, 'Cour d’honneur', 'Tous'],
    ['Vacances de Noël', 'vacances', `${a}-12-19`, `${b}-01-03`, null, 'Tous'],
    ['Reprise des cours', 'rentree', `${b}-01-04`, `${b}-01-04`, null, 'Tous'],
    ['Journée portes ouvertes', 'activite', `${b}-01-30`, `${b}-01-30`, null, 'Tous'],
    ['Examens blancs du BEPC et du Baccalauréat', 'examen', `${b}-02-15`, `${b}-02-19`, null, 'Élèves'],
    ['Journée internationale des droits des femmes', 'ferie', `${b}-03-08`, `${b}-03-08`, null, 'Tous'],
    ['Examens du 2e trimestre', 'examen', `${b}-03-15`, `${b}-03-19`, null, 'Élèves'],
    ['Conseils de classe du 2e trimestre', 'conseil', `${b}-03-24`, `${b}-03-25`, 'Salle de réunion', 'Professeurs'],
    ['Vacances de Pâques', 'vacances', `${b}-03-27`, `${b}-04-11`, null, 'Tous'],
    ['Journée de commémoration de 1947', 'ferie', `${b}-03-29`, `${b}-03-29`, null, 'Tous'],
    ['Fête du travail', 'ferie', `${b}-05-01`, `${b}-05-01`, null, 'Tous'],
    ['Journée sportive et culturelle', 'activite', `${b}-05-14`, `${b}-05-15`, 'Stade municipal', 'Tous'],
    ['Examens du 3e trimestre', 'examen', `${b}-06-07`, `${b}-06-11`, null, 'Élèves'],
    ['Conseils de classe de fin d’année', 'conseil', `${b}-06-17`, `${b}-06-18`, 'Salle de réunion', 'Professeurs'],
    ['Distribution des prix', 'activite', `${b}-06-25`, `${b}-06-25`, 'Cour d’honneur', 'Tous'],
    ['Fête de l’indépendance', 'ferie', `${b}-06-26`, `${b}-06-26`, null, 'Tous'],
    ['Grandes vacances', 'vacances', `${b}-07-03`, `${b}-08-31`, null, 'Tous'],
  ];
  for (const [titre, type, debut, fin, lieu, publicVise] of evenements) {
    planning['agenda.enregistrer'](db, { titre, type, date_debut: debut, date_fin: fin, lieu, public: publicVise });
  }
}

function creerPublications(db, signataire) {
  const aujourdhui = aujourdHui();
  // [type, titre, texte, public, ancienneté en jours, épinglé, important]
  const publications = [
    ['Annonce', 'Calendrier des examens du 1er trimestre', 'Les examens du premier trimestre se tiendront du 30 novembre au 4 décembre.\n\nLes élèves doivent se présenter à 6 h 45, munis de leur carte scolaire et de leur matériel.\n\nAucun retard ne sera toléré.', 'Élèves', 1, 1, 1],
    ['Convocation', 'Réunion des parents des classes de Terminale', 'Les parents des élèves de Terminale sont conviés à une réunion d’information sur le Baccalauréat, le samedi à 9 h en salle 15.\n\nVotre présence est vivement souhaitée.', 'Parents', 2, 0, 0],
    ['Note de service', 'Remise des sujets d’examen', 'Les professeurs sont priés de déposer leurs sujets au secrétariat avant mercredi 12 h.', 'Professeurs', 4, 0, 1],
    ['Circulaire', 'Règlement de l’écolage', 'L’écolage est payable avant le 10 de chaque mois à la caisse de l’établissement, en espèces, par virement ou par Mobile Money.\n\nUn reçu est remis pour chaque paiement. Merci de le conserver.', 'Parents', 9, 1, 0],
    ['Nouvelle', 'Notre équipe remporte le tournoi inter-établissements', 'L’équipe de basket du lycée a remporté la finale du tournoi inter-établissements d’Antsirabe.\n\nFélicitations aux joueurs et à leur encadrement.', 'Tous', 12, 0, 0],
    ['Annonce', 'Ouverture de la bibliothèque le mercredi', 'À partir de la semaine prochaine, la bibliothèque est ouverte le mercredi de 14 h à 17 h pour les élèves de la Troisième à la Terminale.', 'Élèves', 16, 0, 0],
    ['Note de service', 'Saisie des absences', 'Chaque professeur signale les absents au bureau de la surveillance au début de la première heure de cours.', 'Professeurs', 23, 0, 0],
    ['Nouvelle', 'Concours d’éloquence en français', 'Douze élèves de Première et de Terminale ont participé au concours d’éloquence. La première place revient à une élève de Terminale A.', 'Lycée', 30, 0, 0],
    ['Annonce', 'Port de l’uniforme', 'Le port de l’uniforme est obligatoire tous les jours, y compris pendant les devoirs.', 'Élèves', 41, 0, 1],
    ['Convocation', 'Assemblée générale des parents d’élèves', 'Ordre du jour : bilan de l’année écoulée, projets de l’établissement, élection du bureau de l’association.', 'Parents', 55, 0, 0],
    ['Nouvelle', 'Rénovation de la salle informatique', 'La salle informatique a été équipée de nouveaux postes pendant les grandes vacances. Les cours y reprennent dès cette rentrée.', 'Tous', 70, 0, 0],
    ['Circulaire', 'Consignes de rentrée', 'La rentrée a lieu à 7 h. Les listes de fournitures sont affichées à l’entrée de l’établissement.\n\nNous souhaitons à tous une excellente année scolaire.', 'Tous', 82, 0, 0],
  ];
  for (const [type, titre, contenu, publicVise, age, epingle, important] of publications) {
    planning['publications.enregistrer'](db, {
      type, titre, contenu, public: publicVise, epingle, important,
      date_publication: decaler(aujourdhui, -age), auteur: signataire,
    });
  }
}

/** Mois écoulés payés (avec primes et avances), mois en cours à payer. */
function creerSalaires(db, parametres) {
  const aujourdhui = aujourdHui();
  const courant = aujourdhui.slice(0, 7);
  const mois = moisScolaires(parametres.annee_scolaire, parametres.mois_debut, parametres.nombre_mois)
    .filter((m) => m <= courant);
  for (const [rang, m] of (mois.length ? mois : [courant]).entries()) {
    finances['salaires.generer'](db, { mois: m });
    const fiches = finances['salaires.lister'](db, { mois: m });
    for (const [i, fiche] of fiches.entries()) {
      const prime = (i + rang) % 6 === 0 ? 50000 : 0;
      const avance = (i + rang * 3) % 9 === 4 ? 40000 : 0;
      if ((prime || avance) && fiche.base > avance) {
        finances['salaires.modifier'](db, {
          ...fiche,
          primes: prime,
          retenues: avance,
          note: [prime && 'Prime d’encadrement', avance && 'Remboursement d’une avance'].filter(Boolean).join(', '),
        });
      }
    }
    if (m < courant) {
      finances['salaires.payer'](db, { ids: fiches.map((f) => f.id), date_paiement: `${m}-28` });
    }
  }
}

/**
 * @param completer ajoute la démonstration à une base qui contient déjà des saisies,
 *                  sans les modifier (les paramètres déjà enregistrés sont conservés).
 */
export function chargerDemo(db, { completer = false } = {}) {
  const compte = (table) => get(db, `SELECT COUNT(*) AS n FROM ${table}`).n;
  if (!completer && (compte('classes') || compte('professeurs'))) throw new ErreurSaisie(CLE_EXISTANTE);
  const noms = CLASSES.map((c) => c[0]);
  if (get(db, `SELECT 1 AS x FROM classes WHERE nom IN (${noms.map(() => '?').join(', ')})`, ...noms)) {
    throw new ErreurSaisie('Les classes de la démonstration existent déjà dans cette base.');
  }

  transaction(db, () => {
    const enregistres = new Set(all(db, 'SELECT cle FROM parametres').map((r) => r.cle));
    const defauts = {
      etablissement: 'Lycée privé Les Jacarandas',
      devise_etablissement: 'Travail, rigueur, réussite',
      adresse: 'Andrefatsena',
      ville: 'Antsirabe',
      telephone: '034 00 000 00',
      proviseur: 'Mme RAZANAMASY Holy',
      taux_cotisation: 2,
    };
    for (const [cle, valeur] of Object.entries(defauts)) {
      if (!enregistres.has(cle)) ecrire(db, cle, valeur);
    }
    const parametres = lireParametres(db);
    const anneeDebut = Number(parametres.annee_scolaire.slice(0, 4));
    const rentree = `${anneeDebut}-${deux(parametres.mois_debut)}-01`;
    const hasard = generateur(20260901);

    const classes = creerClassesEtProfesseurs(db, hasard, anneeDebut);
    const eleves = creerEleves(db, hasard, classes, anneeDebut, rentree);
    creerPaiements(db, hasard, eleves, parametres);
    creerAgenda(db, anneeDebut);
    creerPublications(db, parametres.proviseur);
  });

  const resultat = planning['edt.generer'](db, { graine: 7 });
  // La paie vient après : les heures des vacataires dépendent de l'emploi du temps.
  transaction(db, () => creerSalaires(db, lireParametres(db)));
  return resultat;
}

export const services = {
  'demo.charger': (db) => chargerDemo(db),
};
