import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonPdf, Tableau, Recherche, Choix, Champ, Formulaire, Modale,
  ActionsLigne, Etiquette, Vide, Onglets, useSaisie,
} from '../components/ui.jsx';
import ChampImage from '../components/ChampImage.jsx';
import { CYCLES, cycleDe, aujourdHui, libelleMois } from '../../electron/shared/constants.js';
import { contient, nomComplet, dateCourte, argent } from '../lib/format.js';
import { listeEleves, ficheEleve, certificatScolarite } from '../pdf/scolarite.js';

const STATUTS = { inscrit: ['Inscrit', 'vert'], parti: ['Parti', 'neutre'], exclu: ['Exclu', 'rouge'] };

function FormEleve({ eleve, classes, onFermer, onEnregistre }) {
  const { valeurs, lier, changer } = useSaisie({
    sexe: 'M', statut: 'inscrit', reduction: 0, date_inscription: aujourdHui(), ...eleve,
  });
  return (
    <Formulaire
      large
      titre={eleve.id ? 'Modifier l’élève' : 'Nouvel élève'}
      onFermer={onFermer}
      onValider={async () => {
        await api('eleves.enregistrer', valeurs);
        await onEnregistre();
      }}
    >
      <ChampImage label="la photo" valeur={valeurs.photo} onChange={(v) => changer('photo', v)} />
      <fieldset>
        <legend>Identité</legend>
        <div className="grille">
          <Champ label="Nom *"><input {...lier('nom')} required autoFocus /></Champ>
          <Champ label="Prénom"><input {...lier('prenom')} /></Champ>
          <Champ label="Sexe"><Choix {...lier('sexe')} options={[['M', 'Masculin'], ['F', 'Féminin']]} /></Champ>
          <Champ label="Date de naissance"><input type="date" {...lier('date_naissance')} /></Champ>
          <Champ label="Lieu de naissance"><input {...lier('lieu_naissance')} /></Champ>
          <Champ label="Adresse"><input {...lier('adresse')} /></Champ>
        </div>
      </fieldset>
      <fieldset>
        <legend>Famille</legend>
        <div className="grille">
          <Champ label="Nom du père"><input {...lier('nom_pere')} /></Champ>
          <Champ label="Nom de la mère"><input {...lier('nom_mere')} /></Champ>
          <Champ label="Tuteur"><input {...lier('tuteur')} /></Champ>
          <Champ label="Téléphone du tuteur"><input type="tel" {...lier('telephone_tuteur')} /></Champ>
        </div>
      </fieldset>
      <fieldset>
        <legend>Scolarité</legend>
        <div className="grille">
          <Champ label="Classe"><Choix {...lier('classe_id')} vide="Sans classe" options={classes.map((c) => [c.id, c.nom])} /></Champ>
          <Champ label="Matricule" aide="Laissez vide pour une numérotation automatique."><input {...lier('matricule')} /></Champ>
          <Champ label="Date d’inscription" aide="L’écolage est dû à partir de ce mois."><input type="date" {...lier('date_inscription')} /></Champ>
          <Champ label="Statut"><Choix {...lier('statut')} options={Object.entries(STATUTS).map(([k, [t]]) => [k, t])} /></Champ>
          <Champ label="Réduction sur l’écolage (%)"><input type="number" min="0" max="100" {...lier('reduction')} /></Champ>
          <Champ label="Observations" large><textarea rows="2" {...lier('observations')} /></Champ>
        </div>
      </fieldset>
    </Formulaire>
  );
}

function BulletinEleve({ eleve }) {
  const { agir } = useApp();
  const [periode, setPeriode] = useState('Trimestre 1');
  const { data, recharger, erreur } = useDonnees('notes.eleve.bulletin', { eleve_id: eleve.id, periode });
  const [lignes, setLignes] = useState([]);

  useEffect(() => {
    if (data) {
      setLignes(data.evaluations.map((e) => ({
        evaluation_id: e.id,
        note: e.note ?? '',
        appreciation: e.appreciation ?? '',
      })));
    }
  }, [data]);

  const modifier = (i, champ, valeur) => setLignes((l) => l.map((ligne, j) => j === i ? { ...ligne, [champ]: valeur } : ligne));
  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!eleve.classe_id) return <Vide titre="Aucune classe"><p>Attribuez une classe à cet élève pour gérer son bulletin.</p></Vide>;

  return (
    <>
      <div className="filtres">
        <Choix
          aria-label="Période"
          value={periode}
          onChange={(e) => setPeriode(e.target.value)}
          options={['Trimestre 1', 'Trimestre 2', 'Trimestre 3', 'Annuel'].map((p) => [p, p])}
        />
        {data?.moyenne_generale != null && (
          <strong className="pousse">Moyenne générale : {data.moyenne_generale.toFixed(2).replace('.', ',')} / 20</strong>
        )}
      </div>
      {!data ? null : data.evaluations.length ? (
        <>
          <div className="defilement">
            <table className="saisie grille-notes">
              <thead><tr><th>Matière</th><th>Type</th><th>Évaluation / examen</th><th>Note</th><th>Appréciation</th><th>Moyenne matière</th></tr></thead>
              <tbody>
                {lignes.map((ligne, i) => {
                  const evaluation = data.evaluations[i];
                  const matiere = data.matieres.find((m) => m.matiere_id === evaluation.matiere_id);
                  return (
                    <tr key={ligne.evaluation_id}>
                      <td><strong>{evaluation.matiere}</strong></td>
                      <td>{evaluation.nature === 'examen' ? 'Examen' : 'Évaluation'}</td>
                      <td>{evaluation.titre}<br /><small>{dateCourte(evaluation.date_evaluation)} · coeff. {evaluation.coefficient}</small></td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          max={evaluation.bareme}
                          step="0.25"
                          value={ligne.note}
                          onChange={(e) => modifier(i, 'note', e.target.value)}
                          aria-label={`Note de ${evaluation.matiere}`}
                        />
                        <small> / {evaluation.bareme}</small>
                      </td>
                      <td>
                        <input
                          className="appreciation"
                          value={ligne.appreciation}
                          onChange={(e) => modifier(i, 'appreciation', e.target.value)}
                        />
                      </td>
                      <td>{matiere?.moyenne == null ? '—' : `${matiere.moyenne.toFixed(2).replace('.', ',')} / 20`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="entre">
            <span />
            <Bouton
              variante="primaire"
              onClick={() => agir(async () => {
                await api('notes.eleve.enregistrer', { eleve_id: eleve.id, periode, lignes });
                await recharger();
              }, 'Bulletin enregistré')}
            >
              Enregistrer le bulletin
            </Bouton>
          </div>
        </>
      ) : <Vide titre="Aucune évaluation"><p>Créez des évaluations pour cette période.</p></Vide>}
    </>
  );
}

function Fiche({ eleve, onFermer, onModifier }) {
  const { params, exporter, allerA } = useApp();
  const { data } = useDonnees('ecolage.registre', { classe_id: eleve.classe_id });
  const situation = data?.lignes.find((l) => l.id === eleve.id);
  const [onglet, setOnglet] = useState('profil');
  const details = [
    ['Matricule', eleve.matricule],
    ['Classe', eleve.classe ?? 'Sans classe'],
    ['Né(e) le', [dateCourte(eleve.date_naissance), eleve.lieu_naissance].filter(Boolean).join(' à ')],
    ['Adresse', eleve.adresse],
    ['Père', eleve.nom_pere],
    ['Mère', eleve.nom_mere],
    ['Tuteur', [eleve.tuteur, eleve.telephone_tuteur].filter(Boolean).join(', ')],
    ['Inscription', dateCourte(eleve.date_inscription)],
    ['Observations', eleve.observations],
  ];
  return (
    <Modale
      large
      titre={nomComplet(eleve)}
      onFermer={onFermer}
      pied={(
        <>
          {onglet === 'profil' && <BoutonPdf onClick={() => exporter(ficheEleve(params, eleve))}>Fiche en PDF</BoutonPdf>}
          {onglet === 'profil' && <BoutonPdf disabled={!eleve.classe_id || eleve.statut !== 'inscrit'} onClick={() => exporter(certificatScolarite(params, eleve))}>
            Certificat de scolarité
          </BoutonPdf>}
          {onglet === 'profil' && <Bouton variante="primaire" onClick={onModifier}>Modifier</Bouton>}
        </>
      )}
    >
      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        options={[['profil', 'Profil'], ['ecolage', 'Écolage'], ['bulletin', 'Bulletin']]}
      />
      {onglet === 'profil' && (
        <div className="fiche">
          {eleve.photo && <img src={eleve.photo} alt={`Photo de ${nomComplet(eleve)}`} />}
          <dl>
            {details.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </div>
      )}
      {onglet === 'ecolage' && (
        situation ? (
          <>
            <h3>Écolage {params.annee_scolaire}</h3>
            <p>
              Déjà versé : <strong>{argent(situation.total_paye, params.monnaie)}</strong>.{' '}
              {situation.arriere
                ? <span className="rouge">Arriéré : {argent(situation.arriere, params.monnaie)} ({[situation.inscription, ...situation.cases].filter((c) => c.echu && c.reste).map((c) => libelleMois(c.mois)).join(', ')}).</span>
                : 'Aucun arriéré.'}
            </p>
            <Bouton variante="lien" onClick={() => allerA('ecolage', { eleve: eleve.id })}>Encaisser un paiement</Bouton>
          </>
        ) : <Vide titre="Aucune information d’écolage" />
      )}
      {onglet === 'bulletin' && <BulletinEleve eleve={eleve} onFermer={onFermer} />}
    </Modale>
  );
}

export default function Eleves({ options }) {
  const { params, agir, confirmer, exporter } = useApp();
  const { data: eleves, recharger, erreur } = useDonnees('eleves.lister');
  const { data: classes } = useDonnees('classes.lister');
  const [recherche, setRecherche] = useState('');
  const [cycle, setCycle] = useState(options.cycle ?? '');
  const [classe, setClasse] = useState(options.classe ?? '');
  const [statut, setStatut] = useState('inscrit');
  const [edition, setEdition] = useState(null);
  const [fiche, setFiche] = useState(null);
  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!eleves || !classes) return null;

  const filtres = eleves.filter((e) => (!statut || e.statut === statut)
    && (!cycle || (e.niveau && cycleDe(e.niveau) === cycle))
    && (!classe || (classe === 'aucune' ? !e.classe_id : String(e.classe_id) === String(classe)))
    && contient(recherche, e.nom, e.prenom, e.matricule, e.tuteur));

  const intitule = [
    classe && classe !== 'aucune' ? classes.find((c) => String(c.id) === String(classe))?.nom : CYCLES[cycle] ?? 'Tout l’établissement',
    recherche && `recherche « ${recherche} »`,
  ].filter(Boolean).join(', ');

  async function supprimer(e) {
    const ok = await confirmer({
      titre: `Supprimer ${nomComplet(e)} ?`,
      message: e.nombre_paiements
        ? `Ses ${e.nombre_paiements} paiement(s) enregistré(s) seront aussi effacés. Pour garder l’historique, modifiez plutôt son statut en « Parti ».`
        : 'Cette suppression est définitive.',
      libelle: 'Supprimer',
      danger: true,
    });
    if (ok) await agir(async () => { await api('eleves.supprimer', { id: e.id }); await recharger(); }, 'Élève supprimé');
  }

  return (
    <>
      <EnTete titre="Élèves" resume={`${filtres.length} élève(s) affiché(s) sur ${eleves.length}`}>
        <BoutonPdf disabled={!filtres.length} onClick={() => exporter(listeEleves(params, filtres, intitule))}>Liste en PDF</BoutonPdf>
        <Bouton variante="primaire" icone={Plus} onClick={() => setEdition(classe && classe !== 'aucune' ? { classe_id: classe } : {})}>Nouvel élève</Bouton>
      </EnTete>
      <div className="filtres">
        <Recherche value={recherche} onChange={setRecherche} placeholder="Nom, matricule ou tuteur" />
        <Choix aria-label="Cycle" value={cycle} onChange={(e) => { setCycle(e.target.value); setClasse(''); }} vide="Collège et lycée" options={Object.entries(CYCLES)} />
        <Choix
          aria-label="Classe"
          value={classe}
          onChange={(e) => setClasse(e.target.value)}
          vide="Toutes les classes"
          options={[...classes.filter((c) => !cycle || cycleDe(c.niveau) === cycle).map((c) => [c.id, c.nom]), ['aucune', 'Sans classe']]}
        />
        <Choix aria-label="Statut" value={statut} onChange={(e) => setStatut(e.target.value)} vide="Tous les statuts" options={Object.entries(STATUTS).map(([k, [t]]) => [k, t])} />
      </div>
      <Tableau
        lignes={filtres}
        onLigne={setFiche}
        vide={(
          <Vide titre={eleves.length ? 'Aucun élève ne correspond à ces filtres' : 'Aucun élève inscrit'}>
            {!eleves.length && <p>Commencez par « Nouvel élève ».</p>}
          </Vide>
        )}
        colonnes={[
          { titre: 'Matricule', rendu: (e) => e.matricule },
          { titre: 'Nom et prénom', rendu: (e) => <><strong>{e.nom}</strong> {e.prenom}</> },
          { titre: 'Sexe', rendu: (e) => e.sexe, classe: 'centre' },
          { titre: 'Classe', rendu: (e) => e.classe ?? <Etiquette ton="jaune">Sans classe</Etiquette> },
          { titre: 'Tuteur', rendu: (e) => e.tuteur },
          { titre: 'Téléphone', rendu: (e) => e.telephone_tuteur },
          { titre: 'Statut', rendu: (e) => <Etiquette ton={STATUTS[e.statut][1]}>{STATUTS[e.statut][0]}</Etiquette> },
          { titre: 'Actions', classe: 'droite', rendu: (e) => <ActionsLigne onModifier={() => setEdition(e)} onSupprimer={() => supprimer(e)} /> },
        ]}
      />
      {fiche && !edition && <Fiche eleve={fiche} onFermer={() => setFiche(null)} onModifier={() => { setEdition(fiche); setFiche(null); }} />}
      {edition && (
        <FormEleve
          eleve={edition}
          classes={classes}
          onFermer={() => setEdition(null)}
          onEnregistre={async () => { await recharger(); setEdition(null); }}
        />
      )}
    </>
  );
}
