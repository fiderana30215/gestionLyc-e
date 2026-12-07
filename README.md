# Gestion Scolaire

Application de bureau **hors ligne** pour le proviseur d'un collège et lycée.
Interface en React, empaquetée avec Electron, données dans une base SQLite locale.

## Fonctions

| Module | Contenu |
| --- | --- |
| Tableau de bord | Frise de l'année, effectifs, écolage encaissé, arriérés, salaires, événements à venir |
| Élèves (collège et lycée) | Ajout, modification, suppression, photo, recherche et filtres, fiche, certificat de scolarité |
| Notes et moyennes | Évaluations et examens par classe/matière/période, bulletins modifiables, classement par moyenne et notes colorées |
| Professeurs | Ajout, modification, suppression, matières, contrat permanent ou vacataire, disponibilités |
| Classes et matières | Niveaux de la 6e à la Terminale, programme hebdomadaire, tarifs, transfert d'élèves |
| Écolage | Registre mois par mois, paiements partiels, plusieurs mois par reçu, impayés, journal |
| Salaires | Génération de la paie du mois, primes et retenues, paiement groupé, fiches de paie |
| Emploi du temps | Génération automatique sans conflit, verrouillage, glisser-déposer, vue classe ou professeur |
| Agenda | Calendrier de l'année scolaire, examens, vacances, réunions, jours fériés |
| Annonces et nouvelles | Annonces, nouvelles, notes de service, circulaires, convocations |
| Exports PDF | Listes, fiches, certificats, reçus, impayés, paie, emplois du temps, agenda, annonces |
| Paramètres | En-tête et logo, année scolaire, horaires, mot de passe, sauvegarde et restauration |

## Premiers pas dans l'application

1. **Paramètres** : nom de l'établissement, logo, proviseur, année scolaire, horaires.
2. **Classes et matières** : créer les matières, puis les classes et leur programme.
3. **Professeurs** : matières enseignées, contrat, heures maximum, disponibilités.
4. **Élèves** : inscrire chaque élève dans sa classe.
5. **Emploi du temps** : « Générer automatiquement ».
6. **Écolage** : cliquer sur une case du registre pour encaisser.
7. **Salaires** : « Générer la paie » à la fin du mois.

Pour découvrir l'application, le tableau de bord d'une base vide propose
**des données de démonstration** (fictives). Ne les mélangez pas avec vos vraies données.

## Développement

Prérequis : Node.js 22.12 ou plus récent.

```powershell
npm install
```

```powershell
npm run dev
```

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Application avec rechargement automatique |
| `npm start` | Compile l'interface puis lance l'application |
| `npm test` | Tests des règles de gestion et du générateur d'emploi du temps |
| `npm run e2e` | Parcours complet dans la vraie application (captures dans `test-resultats/`) |
| `npm run icon` | Redessine l'icône |
| `npm run dist` | Crée les fichiers `.exe` dans `release/` |

## Fichiers `.exe`

`npm run dist` produit :

- `release/GestionScolaire-Installation-1.0.0.exe` : installateur avec raccourci sur le bureau ;
- `release/GestionScolaire-Portable-1.0.0.exe` : s'exécute sans installation.

Les exécutables ne sont pas signés : au premier lancement, Windows SmartScreen peut
afficher un avertissement (« Informations complémentaires », puis « Exécuter quand même »).

## Données et sauvegardes

La base se trouve dans `%APPDATA%\gestion-scolaire\gestion-scolaire.db`
(bouton « Ouvrir le dossier des données » dans les paramètres ; en développement le dossier
est `gestion-scolaire-dev`). La version portable
utilise le même emplacement : **copier le `.exe` sur un autre ordinateur ne copie pas les données**.
Pour changer d’ordinateur, dans **Paramètres → Sécurité et données** :

1. Sur l’ancien ordinateur, cliquez sur **Exporter la base de données** et enregistrez le fichier `.db`
   sur une clé USB ou un autre support.
2. Installez et ouvrez Gestion Scolaire sur le nouvel ordinateur.
3. Dans les mêmes paramètres, cliquez sur **Importer une base de données**, sélectionnez le fichier
   `.db`, puis confirmez le remplacement.

L’import remplace toutes les données du nouvel ordinateur. Une copie de sa base actuelle est créée
avant le remplacement. Le fichier exporté contient les données de l’établissement et n’est pas chiffré ;
gardez-le dans un endroit sûr. Une copie automatique locale est aussi faite chaque jour d’utilisation
(10 conservées, dossier `sauvegardes`).

L'application est conçue pour **un seul poste**. Le mot de passe facultatif bloque
l'interface mais ne chiffre pas le fichier de données.

## Organisation du code

```
electron/
  main.js            fenêtre, canal entre l'interface et les services
  preload.cjs        seule passerelle exposée à l'interface
  fichiers.js        PDF, sauvegarde, restauration
  db/                schéma SQLite et accès aux données
  services/          règles de gestion ; generateur.js construit l'emploi du temps
  shared/            constantes communes
src/
  pages/             un écran par module
  components/        éléments réutilisables
  pdf/               modèles des documents imprimés
tests/               tests automatiques
```

## Règles de calcul

- **Écolage** : dû chaque mois payant à partir du mois d'inscription, diminué de la réduction
  de l'élève. Un mois commencé et non soldé compte comme arriéré. Un changement de tarif
  d'une classe s'applique à tous les mois de l'année.
- **Salaire d'un permanent** : salaire mensuel + primes − retenues sociales − autres retenues.
- **Salaire d'un vacataire** : heures de l'emploi du temps × semaines par mois × taux horaire.
  Les heures sont modifiables sur chaque fiche.
- L'impôt sur le revenu n'est pas calculé : saisissez-le dans « Autres retenues ».

## Générateur d'emploi du temps

Il respecte toujours : un seul cours à la fois par classe et par professeur, les
indisponibilités, les créneaux libres, les cours verrouillés, et au plus 2 h par jour d'une
matière dans une classe (davantage seulement si le volume hebdomadaire l'impose).
Il cherche ensuite à répartir les matières et à limiter les trous. Les salles ne sont pas
contrôlées : chaque classe est supposée garder la sienne. Les heures impossibles à placer
sont listées avec leur cause.

---

Conçu et réalisé par **HL Fiderana**.
