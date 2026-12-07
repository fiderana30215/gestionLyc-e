// Parcours complet de l'application réelle (Electron) sur une base temporaire.
// Usage : npm run e2e   (ou GS_EXECUTABLE=release/win-unpacked/….exe node scripts/e2e.mjs)
import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, statSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const racine = mkdtempSync(path.join(tmpdir(), 'gs-e2e-'));
const resultats = path.resolve('test-resultats');
const exports_ = path.join(resultats, 'pdf');
const captures = path.join(resultats, 'captures');
// Seuls les fichiers du parcours précédent sont effacés (un dossier ouvert ailleurs reste en place).
for (const d of [exports_, captures]) {
  mkdirSync(d, { recursive: true });
  for (const f of readdirSync(d)) rmSync(path.join(d, f), { force: true });
}

const executable = process.env.GS_EXECUTABLE;
const env = { ...process.env, GS_DOSSIER_DONNEES: path.join(racine, 'donnees'), GS_DOSSIER_EXPORT: exports_ };
const appli = await electron.launch(executable
  ? { executablePath: path.resolve(executable), env }
  : { args: ['.'], env });

const erreurs = [];
try {
  const page = await appli.firstWindow();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.setDefaultTimeout(20000);
  /** Fixe la taille utile de la fenêtre, une fois qu'elle est affichée. */
  const dimensionner = async (largeur, hauteur) => {
    // La fenêtre s'agrandit à son ouverture : on insiste jusqu'à obtenir la taille voulue.
    for (let essai = 0; essai < 40; essai += 1) {
      await appli.evaluate(({ BrowserWindow }, taille) => {
        const f = BrowserWindow.getAllWindows()[0];
        if (!f.isVisible()) return;
        if (f.isMaximized()) f.unmaximize();
        f.setContentSize(...taille);
      }, [largeur, hauteur]);
      await page.waitForTimeout(250);
      if (Math.abs(await page.evaluate(() => window.innerWidth) - largeur) < 30) return;
    }
    const obtenue = await page.evaluate(() => [window.innerWidth, window.innerHeight, window.devicePixelRatio]);
    throw new Error(`Taille ${largeur} non obtenue : ${obtenue.join(' × ')}`);
  };

  const capture = (nom) => page.screenshot({ path: path.join(captures, `${nom}.png`) });
  const menu = (libelle) => page.locator('.menu').getByRole('button', { name: libelle, exact: true }).click();
  const bouton = (nom) => page.getByRole('button', { name: nom, exact: true });
  const message = (texte) => page.locator('.message', { hasText: texte }).first().waitFor();
  const pdf = async (declencheur, motif) => {
    const avant = new Set(readdirSync(exports_));
    await declencheur.click();
    const limite = Date.now() + 30000;
    while (Date.now() < limite) {
      const nouveau = readdirSync(exports_).find((f) => !avant.has(f));
      if (nouveau && statSync(path.join(exports_, nouveau)).size > 2000) {
        assert.match(nouveau, motif);
        assert.equal(readFileSync(path.join(exports_, nouveau)).subarray(0, 4).toString(), '%PDF');
        return nouveau;
      }
      await page.waitForTimeout(150);
    }
    throw new Error(`PDF non produit : ${motif} ; erreurs : ${await page.locator('.message').allInnerTexts()}`);
  };

  await page.getByRole('heading', { name: 'Préparez votre établissement' }).waitFor();
  await dimensionner(1440, 900);
  await capture('00-premier-lancement');
  assert.match(await page.locator('.contenu .signature-app').innerText(), /HL Fiderana/);
  await bouton('Essayer avec des données de démonstration').click();
  await message('Données de démonstration chargées');
  await page.getByText('élèves inscrits').waitFor();
  await capture('01-tableau-de-bord');

  // Élèves : création, fiche, PDF, suppression.
  await menu('Élèves');
  await bouton('Nouvel élève').click();
  const fenetre = page.locator('dialog[open]').last();
  await fenetre.getByLabel('Nom *').fill('Testeur <b>&</b>');
  await fenetre.getByLabel('Prénom').fill('Élodie');
  await fenetre.getByLabel('Classe').selectOption({ label: '6ème A' });
  await capture('02-nouvel-eleve');
  await bouton('Enregistrer').click();
  await page.getByRole('searchbox').fill('testeur');
  await page.getByRole('cell', { name: 'Élodie' }).click();
  await pdf(bouton('Fiche en PDF'), /Fiche élève/);
  await pdf(bouton('Certificat de scolarité'), /Certificat/);
  await bouton('Fermer').click();
  await bouton('Supprimer').click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Supprimer' }).click();
  await message('Élève supprimé');
  await page.getByRole('searchbox').fill('');
  await capture('03-eleves');
  await pdf(bouton('Liste en PDF'), /Liste des élèves/);

  await menu('Professeurs');
  await capture('04-professeurs');
  await pdf(bouton('Liste en PDF'), /Liste des professeurs/);
  await pdf(bouton('Fiche en PDF').first(), /Fiche professeur/);
  await bouton('Modifier').first().click();
  await capture('05-fiche-professeur');
  await bouton('Enregistrer').click();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });

  await menu('Classes et matières');
  await capture('06-classes');
  await bouton('Programme').first().click();
  await capture('07-programme');
  await bouton('Enregistrer').click();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });

  // Bulletins : les élèves sont classés par moyenne croissante et les notes sont modifiables.
  const bulletinTest = await page.evaluate(async () => {
    const [classes, matieres, eleves] = await Promise.all([
      window.gestion.appeler('classes.lister'),
      window.gestion.appeler('matieres.lister'),
      window.gestion.appeler('eleves.lister'),
    ]);
    const classe = classes.data.find((c) => eleves.data.some((e) => e.classe_id === c.id && e.statut === 'inscrit'));
    const inscrits = eleves.data.filter((e) => e.classe_id === classe.id && e.statut === 'inscrit');
    const matiere = matieres.data[0];
    const creer = (nature, titre) => window.gestion.appeler('notes.evaluation.enregistrer', {
      classe_id: classe.id,
      matiere_id: matiere.id,
      nature,
      periode: 'Trimestre 1',
      titre,
      date_evaluation: '2026-11-20',
      bareme: 20,
      coefficient: 1,
    });
    const devoir = await creer('evaluation', 'Devoir de test');
    const examen = await creer('examen', 'Examen de test');
    await window.gestion.appeler('notes.eleve.enregistrer', {
      eleve_id: inscrits[0].id,
      periode: 'Trimestre 1',
      lignes: [{ evaluation_id: devoir.data, note: 8 }, { evaluation_id: examen.data, note: 12 }],
    });
    await window.gestion.appeler('notes.eleve.enregistrer', {
      eleve_id: inscrits[1].id,
      periode: 'Trimestre 1',
      lignes: [{ evaluation_id: devoir.data, note: 16 }, { evaluation_id: examen.data, note: 18 }],
    });
    return { classe: classe.id, eleve: inscrits[0].nom, matiere: matiere.nom };
  });
  await menu('Notes et moyennes');
  await page.getByRole('combobox', { name: 'Classe' }).selectOption(String(bulletinTest.classe));
  await page.getByRole('tab', { name: 'Bulletins' }).click();
  await page.locator('tbody tr.cliquable').first().waitFor();
  assert.match(await page.locator('tbody tr.cliquable').first().innerText(), new RegExp(bulletinTest.eleve));
  await page.locator('tbody tr.cliquable').first().click();
  const bulletinDialog = page.locator('dialog[open]').last();
  await bulletinDialog.getByRole('heading', { name: /Bulletin de/ }).waitFor();
  await bulletinDialog.getByText('Devoir de test').waitFor();
  assert.equal(await bulletinDialog.locator('input.note-superieure').count(), 1);
  assert.equal(await bulletinDialog.locator('input.note-inferieure').count(), 1);
  await bulletinDialog.getByLabel(new RegExp(`Évaluation Devoir de test, ${bulletinTest.matiere}`)).fill('12');
  await bouton('Enregistrer le bulletin').click();
  await bulletinDialog.waitFor({ state: 'detached' });

  await menu('Emploi du temps');
  await bouton('Générer automatiquement').click();
  await bouton('Générer').click();
  await page.locator('.bilan-generation').waitFor();
  assert.doesNotMatch(await page.locator('.bilan-generation').innerText(), /non placée/);
  await capture('08-emploi-du-temps');
  const premier = page.locator('.semaine button.cours').first();
  await premier.click();
  await page.locator('dialog[open]').getByLabel(/^Verrouiller/).check();
  await bouton('Enregistrer').click();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  await page.locator('.semaine [aria-label="Verrouillé"]').first().waitFor();
  // Glisser-déposer : le cours verrouillé est déplacé ou le refus est expliqué.
  const cases = page.locator('.semaine.emploi td:not(.ferme) button');
  await cases.nth(0).dragTo(cases.nth(1));
  await page.waitForTimeout(400);
  await pdf(bouton('Imprimer cette grille'), /Emploi du temps 6ème A/);
  await pdf(bouton('Toutes les classes'), /des classes/);
  await page.getByRole('tab', { name: 'Par professeur' }).click();
  await pdf(bouton('Tous les professeurs'), /des professeurs/);
  await capture('09-emploi-du-temps-professeur');

  await menu('Agenda de l’année');
  await capture('10-agenda');
  await bouton('Nouvel événement').click();
  await page.locator('dialog[open]').getByLabel('Titre *').fill('Portes ouvertes');
  await bouton('Enregistrer').click();
  await page.getByText('Portes ouvertes').first().waitFor();
  await pdf(bouton('Calendrier annuel'), /Agenda/);
  await pdf(bouton('Liste en PDF'), /Événements/);

  await menu('Annonces et nouvelles');
  await capture('11-annonces');
  await bouton('Nouvelle publication').click();
  await page.locator('dialog[open]').getByLabel('Titre *').fill('Fermeture exceptionnelle');
  await page.locator('dialog[open]').getByLabel('Texte *').fill('L’établissement sera fermé vendredi.\n\nMerci de votre compréhension.');
  await bouton('Enregistrer').click();
  await page.getByRole('heading', { name: 'Fermeture exceptionnelle' }).waitFor();
  await pdf(bouton('Imprimer en PDF'), /Annonce - Fermeture/);
  await pdf(bouton('Recueil en PDF'), /Recueil/);

  await menu('Écolage');
  await capture('12-ecolage');
  await pdf(bouton('Registre en PDF'), /Registre/);
  await page.getByRole('tab', { name: /Impayés/ }).click();
  await capture('13-impayes');
  await pdf(bouton('Liste des impayés en PDF'), /Impayés/);
  await page.locator('tbody tr.cliquable').first().click();
  await capture('14-encaissement');
  await pdf(page.locator('dialog[open]').getByRole('button', { name: /^Encaisser/ }), /Reçu/);
  await bouton('Fermer').click();
  await page.getByRole('tab', { name: 'Journal des reçus' }).click();
  await pdf(bouton('Journal en PDF'), /Journal/);

  await menu('Salaires');
  await capture('15-salaires');
  await page.getByLabel('Tout sélectionner').check();
  await page.getByRole('button', { name: /^Payer la sélection/ }).click();
  await bouton('Marquer comme payé').click();
  await page.getByText('0 fiche(s) en attente').waitFor();
  await pdf(bouton('État de paie'), /État de paie/);
  await pdf(bouton('Toutes les fiches'), /Fiches de paie/);
  await capture('16-salaires-payes');

  await menu('Paramètres');
  await capture('17-parametres');
  await bouton('Enregistrer').click();
  await message('Paramètres enregistrés');
  await page.getByRole('tab', { name: 'Horaires de cours' }).click();
  await capture('18-horaires');
  await bouton('Enregistrer').click();
  await message('Paramètres enregistrés');
  await page.getByRole('tab', { name: 'Sécurité et données' }).click();
  await bouton('Exporter la base de données').click();
  await message('Base exportée');
  assert.ok(readdirSync(exports_).some((f) => f.endsWith('.db')));
  await page.getByLabel('Nouveau mot de passe').fill('essai-123456');
  await page.getByLabel('Confirmer le nouveau').fill('essai-123456');
  await bouton('Enregistrer le mot de passe').click();
  await message('Mot de passe enregistré');
  await page.locator('.menu .verrouiller').click();
  await page.getByLabel('Mot de passe du proviseur').waitFor();
  await capture('19-verrou');
  await page.locator('.verrou .signature-app').waitFor();
  const refus = await page.evaluate(() => window.gestion.appeler('eleves.lister'));
  assert.equal(refus.ok, false, 'les données doivent être inaccessibles quand l’application est verrouillée');
  await page.getByLabel('Mot de passe du proviseur').fill('essai-123456');
  await bouton('Ouvrir').click();
  await page.locator('.menu').waitFor();

  // Restauration : un élève ajouté après la sauvegarde doit disparaître.
  const compter = () => page.evaluate(async () => (await window.gestion.appeler('eleves.lister')).data.length);
  const avantAjout = await compter();
  await page.evaluate(() => window.gestion.appeler('eleves.enregistrer', { nom: 'Apres sauvegarde' }));
  assert.equal(await compter(), avantAjout + 1);
  const sauvegarde = path.join(exports_, readdirSync(exports_).find((f) => f.endsWith('.db')));
  await appli.evaluate(({ dialog }, chemin) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chemin] });
    dialog.showMessageBox = async () => ({ response: 1 });
  }, sauvegarde);
  const recharge = page.waitForEvent('load');
  await menu('Paramètres');
  await page.getByRole('tab', { name: 'Sécurité et données' }).click();
  await bouton('Importer une base de données').click();
  await recharge;
  await page.locator('.menu').waitFor();
  // La sauvegarde a été faite avant la création du mot de passe : pas de verrou.
  assert.equal(await compter(), avantAjout);

  // Fenêtre à sa taille minimale : pas de débordement horizontal de la page.
  await dimensionner(1040, 660);
  for (const libelle of ['Tableau de bord', 'Élèves', 'Professeurs', 'Écolage', 'Emploi du temps', 'Agenda de l’année', 'Salaires']) {
    await menu(libelle);
    await page.waitForTimeout(350);
    const debordement = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (debordement > 1) erreurs.push(`Débordement de ${debordement}px sur la page ${libelle}`);
    await capture(`petit-${libelle.split(' ')[0]}`);
  }

  assert.deepEqual(erreurs, []);
  console.log(`Parcours réussi : ${readdirSync(exports_).length} fichiers exportés, captures dans ${captures}`);
} catch (error) {
  console.error('Échec :', error.message);
  if (erreurs.length) console.error('Erreurs de la page :', erreurs);
  const page = appli.windows()[0];
  await page?.screenshot({ path: path.join(captures, 'echec.png') }).catch(() => {});
  process.exitCode = 1;
} finally {
  await appli.close();
  rmSync(racine, { recursive: true, force: true });
}
