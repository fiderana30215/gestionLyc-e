import { useState } from 'react';
import { Plus, X, Download, Upload, FolderOpen } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp } from '../lib/contexte.jsx';
import { EnTete, Bouton, BoutonIcone, Choix, Champ, Onglets, useSaisie } from '../components/ui.jsx';
import ChampImage from '../components/ChampImage.jsx';
import GrilleSemaine from '../components/GrilleSemaine.jsx';
import { JOURS, MOIS } from '../../electron/shared/constants.js';

/** Section avec son propre bouton d'enregistrement. */
function Section({ children, onEnregistrer }) {
  const { agir } = useApp();
  return (
    <form
      className="panneau reglages"
      onSubmit={(e) => { e.preventDefault(); agir(onEnregistrer, 'Paramètres enregistrés'); }}
    >
      {children}
      <div className="actions"><button type="submit" className="bouton primaire">Enregistrer</button></div>
    </form>
  );
}

function useEnregistrement(valeurs, cles) {
  const { rechargerParams } = useApp();
  return async () => {
    await api('parametres.enregistrer', Object.fromEntries(cles.map((c) => [c, valeurs[c]])));
    await rechargerParams();
  };
}

function Etablissement() {
  const { params } = useApp();
  const { valeurs, lier, changer } = useSaisie(params);
  const enregistrer = useEnregistrement(valeurs, ['etablissement', 'devise_etablissement', 'adresse', 'ville', 'telephone', 'email', 'proviseur', 'logo']);
  return (
    <Section onEnregistrer={enregistrer}>
      <p className="aide">Ces informations forment l’en-tête de tous les documents PDF.</p>
      <ChampImage label="le logo" valeur={valeurs.logo} onChange={(v) => changer('logo', v)} cote={300} format="image/png" />
      <div className="grille">
        <Champ label="Nom de l’établissement *"><input {...lier('etablissement')} required /></Champ>
        <Champ label="Slogan de l’établissement" aide="Imprimé sous le nom, sur les documents."><input {...lier('devise_etablissement')} /></Champ>
        <Champ label="Nom du proviseur"><input {...lier('proviseur')} /></Champ>
        <Champ label="Adresse"><input {...lier('adresse')} /></Champ>
        <Champ label="Ville"><input {...lier('ville')} /></Champ>
        <Champ label="Téléphone"><input {...lier('telephone')} /></Champ>
        <Champ label="E-mail"><input type="email" {...lier('email')} /></Champ>
      </div>
    </Section>
  );
}

function Annee() {
  const { params } = useApp();
  const { valeurs, lier } = useSaisie(params);
  const enregistrer = useEnregistrement(valeurs, ['annee_scolaire', 'mois_debut', 'nombre_mois', 'monnaie', 'taux_cotisation', 'semaines_par_mois']);
  return (
    <Section onEnregistrer={enregistrer}>
      <h2>Année scolaire et écolage</h2>
      <div className="grille">
        <Champ label="Année scolaire" aide="Les paiements sont classés par année : changer d’année ouvre un registre vierge."><input {...lier('annee_scolaire')} pattern="\d{4}-\d{4}" required /></Champ>
        <Champ label="Premier mois d’écolage"><Choix {...lier('mois_debut')} options={MOIS.map((m, i) => [i + 1, m])} /></Champ>
        <Champ label="Nombre de mois payants"><input type="number" min="1" max="12" {...lier('nombre_mois')} /></Champ>
        <Champ label="Monnaie"><input {...lier('monnaie')} maxLength="8" /></Champ>
      </div>
      <h2>Paie</h2>
      <div className="grille">
        <Champ label="Retenues sociales (% du brut)" aide="Part salariale retenue sur chaque fiche. Vérifiez le taux en vigueur."><input type="number" min="0" max="60" step="0.1" {...lier('taux_cotisation')} /></Champ>
        <Champ label="Semaines comptées par mois" aide="Heures d’un vacataire = heures hebdomadaires × ce nombre."><input type="number" min="1" max="5" step="0.1" {...lier('semaines_par_mois')} /></Champ>
      </div>
    </Section>
  );
}

function Horaires() {
  const { params } = useApp();
  const { valeurs, changer } = useSaisie(params);
  const enregistrer = useEnregistrement(valeurs, ['jours', 'creneaux', 'fermes']);
  const { creneaux, jours, fermes } = valeurs;
  const modifier = (i, champ, v) => changer('creneaux', creneaux.map((c, j) => (j === i ? { ...c, [champ]: v } : c)));
  const basculer = (champ, liste, v) => changer(champ, liste.includes(v) ? liste.filter((x) => x !== v) : [...liste, v].sort());
  return (
    <Section onEnregistrer={enregistrer}>
      <p className="aide">Les cours placés sur un jour ou un créneau supprimé sont retirés de l’emploi du temps.</p>
      <h2>Jours de cours</h2>
      <div className="cases">
        {JOURS.map((j, i) => (
          <label key={j}><input type="checkbox" checked={jours.includes(i)} onChange={() => basculer('jours', jours, i)} />{j}</label>
        ))}
      </div>
      <h2>Créneaux horaires</h2>
      <p className="aide">Un intervalle entre deux créneaux apparaît comme une pause.</p>
      <div className="creneaux">
        {creneaux.map((c, i) => (
          <div key={i}>
            <span>Créneau {i + 1}</span>
            <input type="time" aria-label={`Début du créneau ${i + 1}`} value={c.debut} onChange={(e) => modifier(i, 'debut', e.target.value)} required />
            <input type="time" aria-label={`Fin du créneau ${i + 1}`} value={c.fin} onChange={(e) => modifier(i, 'fin', e.target.value)} required />
            <BoutonIcone icone={X} libelle="Retirer ce créneau" disabled={creneaux.length === 1} onClick={() => changer('creneaux', creneaux.filter((_, j) => j !== i))} />
          </div>
        ))}
        <Bouton icone={Plus} disabled={creneaux.length >= 14} onClick={() => changer('creneaux', [...creneaux, { debut: creneaux.at(-1).fin, fin: '' }])}>Ajouter un créneau</Bouton>
      </div>
      <h2>Demi-journées libres</h2>
      <p className="aide">Cliquez sur les cases sans cours, par exemple le mercredi après-midi.</p>
      <GrilleSemaine
        params={{ jours: [...jours].sort(), creneaux, fermes }}
        classe="disponibilites"
        cellule={(j, i) => {
          const cle = `${j}-${i}`;
          const ferme = fermes.includes(cle);
          return (
            <td>
              <button type="button" className={ferme ? 'absent' : ''} aria-pressed={ferme} aria-label={`${JOURS[j]}, créneau ${i + 1}`} onClick={() => basculer('fermes', fermes, cle)}>
                {ferme ? 'Libre' : 'Cours'}
              </button>
            </td>
          );
        }}
      />
    </Section>
  );
}

function SecuriteDonnees() {
  const { agir, confirmer, rechargerParams } = useApp();
  const { valeurs, lier, setValeurs } = useSaisie({});
  const definir = (retirer) => agir(async () => {
    if (!retirer && valeurs.nouveau !== valeurs.confirmation) throw new Error('Les deux saisies du nouveau mot de passe diffèrent.');
    if (!retirer && !valeurs.nouveau) throw new Error('Saisissez un nouveau mot de passe.');
    await api('securite.definir', { actuel: valeurs.actuel, nouveau: retirer ? '' : valeurs.nouveau });
    setValeurs({});
  }, retirer ? 'Mot de passe retiré' : 'Mot de passe enregistré');

  return (
    <>
      <form className="panneau reglages" onSubmit={(e) => { e.preventDefault(); definir(false); }}>
        <h2>Mot de passe à l’ouverture</h2>
        <p className="aide">
          Facultatif. Il bloque l’accès à l’application, sans chiffrer le fichier de données.
          Conservez-le : il n’existe pas de procédure de récupération.
        </p>
        <div className="grille">
          <Champ label="Mot de passe actuel" aide="Laissez vide s’il n’y en a pas encore."><input type="password" {...lier('actuel')} autoComplete="off" /></Champ>
          <Champ label="Nouveau mot de passe"><input type="password" {...lier('nouveau')} autoComplete="new-password" /></Champ>
          <Champ label="Confirmer le nouveau"><input type="password" {...lier('confirmation')} autoComplete="new-password" /></Champ>
        </div>
        <div className="actions">
          <Bouton variante="lien rouge" onClick={() => definir(true)}>Retirer le mot de passe</Bouton>
          <button type="submit" className="bouton primaire">Enregistrer le mot de passe</button>
        </div>
      </form>

      <section className="panneau reglages">
        <h2>Transférer les données vers un autre ordinateur</h2>
        <p className="aide">
          Sur l’ancien ordinateur, exportez la base et copiez le fichier .db sur une clé USB.
          Sur le nouvel ordinateur, installez Gestion Scolaire puis importez ce fichier.
          L’import remplace les données de l’ordinateur actuel ; une copie de sécurité est faite avant.
          Les fichiers exportés ne sont pas chiffrés.
        </p>
        <div className="actions gauche">
          <Bouton
            variante="primaire"
            icone={Download}
            onClick={() => agir(() => api('base.sauvegarder'), (chemin) => chemin && `Base exportée : ${chemin}`)}
          >
            Exporter la base de données
          </Bouton>
          <Bouton icone={Upload} onClick={() => agir(() => api('base.restaurer'))}>Importer une base de données</Bouton>
          <Bouton icone={FolderOpen} onClick={() => agir(() => api('base.dossier'))}>Ouvrir le dossier des données</Bouton>
        </div>
        <h2>Données de démonstration</h2>
        <p className="aide">Remplit une base vide avec un établissement fictif, pour découvrir l’application.</p>
        <div className="actions gauche">
          <Bouton onClick={async () => {
            if (await confirmer({ titre: 'Charger les données de démonstration ?', message: 'À réserver à une base vide, avant de saisir vos vraies données.' })) {
              await agir(async () => { await api('demo.charger'); await rechargerParams(); }, 'Données de démonstration chargées');
            }
          }}
          >
            Charger la démonstration
          </Bouton>
        </div>
      </section>
    </>
  );
}

export default function Parametres({ options }) {
  const { params } = useApp();
  const [onglet, setOnglet] = useState(options.onglet ?? 'etablissement');
  // La clé réinitialise le formulaire quand les paramètres changent (démonstration, restauration).
  const cle = JSON.stringify(params);
  return (
    <>
      <EnTete titre="Paramètres" />
      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        options={[['etablissement', 'Établissement'], ['annee', 'Année et finances'], ['horaires', 'Horaires de cours'], ['securite', 'Sécurité et données']]}
      />
      {onglet === 'etablissement' && <Etablissement key={cle} />}
      {onglet === 'annee' && <Annee key={cle} />}
      {onglet === 'horaires' && <Horaires key={cle} />}
      {onglet === 'securite' && <SecuriteDonnees />}
    </>
  );
}
