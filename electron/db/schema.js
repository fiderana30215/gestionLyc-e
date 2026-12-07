export const SCHEMA_VERSION = 3;

export const SCHEMA = `
CREATE TABLE parametres (
  cle TEXT PRIMARY KEY,
  valeur TEXT NOT NULL
);

CREATE TABLE classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL UNIQUE COLLATE NOCASE,
  niveau TEXT NOT NULL,
  serie TEXT,
  salle TEXT,
  frais_mensuel INTEGER NOT NULL DEFAULT 0,
  frais_inscription INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE matieres (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nom TEXT NOT NULL UNIQUE COLLATE NOCASE,
  code TEXT,
  couleur TEXT NOT NULL DEFAULT '#2457a6'
);

CREATE TABLE professeurs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  matricule TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  prenom TEXT,
  sexe TEXT NOT NULL DEFAULT 'M',
  date_naissance TEXT,
  cin TEXT,
  telephone TEXT,
  email TEXT,
  adresse TEXT,
  date_embauche TEXT,
  type_contrat TEXT NOT NULL DEFAULT 'permanent',
  salaire_base INTEGER NOT NULL DEFAULT 0,
  taux_horaire INTEGER NOT NULL DEFAULT 0,
  heures_max INTEGER NOT NULL DEFAULT 24,
  mode_paiement TEXT NOT NULL DEFAULT 'Espèces',
  compte TEXT,
  statut TEXT NOT NULL DEFAULT 'actif'
);

CREATE TABLE professeur_matieres (
  professeur_id INTEGER NOT NULL REFERENCES professeurs(id) ON DELETE CASCADE,
  matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
  PRIMARY KEY (professeur_id, matiere_id)
);

CREATE TABLE professeur_indisponibilites (
  professeur_id INTEGER NOT NULL REFERENCES professeurs(id) ON DELETE CASCADE,
  jour INTEGER NOT NULL,
  creneau INTEGER NOT NULL,
  PRIMARY KEY (professeur_id, jour, creneau)
);

CREATE TABLE programme (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  classe_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
  heures INTEGER NOT NULL,
  professeur_id INTEGER REFERENCES professeurs(id) ON DELETE SET NULL,
  UNIQUE (classe_id, matiere_id)
);

CREATE TABLE eleves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  matricule TEXT NOT NULL UNIQUE,
  nom TEXT NOT NULL,
  prenom TEXT,
  sexe TEXT NOT NULL DEFAULT 'M',
  date_naissance TEXT,
  lieu_naissance TEXT,
  adresse TEXT,
  classe_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  nom_pere TEXT,
  nom_mere TEXT,
  tuteur TEXT,
  telephone_tuteur TEXT,
  date_inscription TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'inscrit',
  reduction INTEGER NOT NULL DEFAULT 0,
  photo TEXT,
  observations TEXT
);
CREATE INDEX idx_eleves_classe ON eleves(classe_id);

CREATE TABLE paiements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  eleve_id INTEGER NOT NULL REFERENCES eleves(id) ON DELETE CASCADE,
  annee TEXT NOT NULL,
  mois TEXT NOT NULL,
  montant INTEGER NOT NULL CHECK (montant > 0),
  date_paiement TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'Espèces',
  recu TEXT NOT NULL,
  note TEXT
);
CREATE INDEX idx_paiements_eleve ON paiements(eleve_id, annee);

CREATE TABLE salaires (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  professeur_id INTEGER NOT NULL REFERENCES professeurs(id) ON DELETE CASCADE,
  mois TEXT NOT NULL,
  type_contrat TEXT NOT NULL,
  heures REAL NOT NULL DEFAULT 0,
  taux_horaire INTEGER NOT NULL DEFAULT 0,
  base INTEGER NOT NULL DEFAULT 0,
  primes INTEGER NOT NULL DEFAULT 0,
  cotisations INTEGER NOT NULL DEFAULT 0,
  retenues INTEGER NOT NULL DEFAULT 0,
  net INTEGER NOT NULL DEFAULT 0,
  statut TEXT NOT NULL DEFAULT 'en_attente',
  date_paiement TEXT,
  mode TEXT,
  note TEXT,
  UNIQUE (professeur_id, mois)
);

CREATE TABLE seances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  classe_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
  professeur_id INTEGER REFERENCES professeurs(id) ON DELETE SET NULL,
  jour INTEGER NOT NULL,
  creneau INTEGER NOT NULL,
  verrouille INTEGER NOT NULL DEFAULT 0,
  UNIQUE (classe_id, jour, creneau),
  UNIQUE (professeur_id, jour, creneau)
);

CREATE TABLE evenements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titre TEXT NOT NULL,
  type TEXT NOT NULL,
  date_debut TEXT NOT NULL,
  date_fin TEXT NOT NULL,
  lieu TEXT,
  public TEXT NOT NULL DEFAULT 'Tous',
  description TEXT
);

CREATE TABLE publications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  titre TEXT NOT NULL,
  contenu TEXT NOT NULL,
  public TEXT NOT NULL DEFAULT 'Tous',
  date_publication TEXT NOT NULL,
  auteur TEXT,
  important INTEGER NOT NULL DEFAULT 0,
  epingle INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE evaluations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  classe_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
  nature TEXT NOT NULL DEFAULT 'evaluation',
  periode TEXT NOT NULL,
  titre TEXT NOT NULL,
  date_evaluation TEXT NOT NULL,
  bareme REAL NOT NULL DEFAULT 20,
  coefficient REAL NOT NULL DEFAULT 1
);
CREATE INDEX idx_evaluations_classe ON evaluations(classe_id, periode);

CREATE TABLE notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  evaluation_id INTEGER NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
  eleve_id INTEGER NOT NULL REFERENCES eleves(id) ON DELETE CASCADE,
  note REAL,
  appreciation TEXT,
  UNIQUE (evaluation_id, eleve_id)
);
CREATE INDEX idx_notes_eleve ON notes(eleve_id);
`;
