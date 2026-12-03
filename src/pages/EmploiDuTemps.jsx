import { useState } from 'react';
import { Wand2, Lock, Eraser } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonPdf, Choix, Champ, Formulaire, Modale, Onglets, Vide, useSaisie,
} from '../components/ui.jsx';
import GrilleSemaine from '../components/GrilleSemaine.jsx';
import { JOURS } from '../../electron/shared/constants.js';
import { nomComplet } from '../lib/format.js';
import { emploisDuTemps } from '../pdf/planning.js';

function FormSeance({ seance, classe, programme, profs, onFermer, onChange }) {
  const { params, agir } = useApp();
  // Un cours ajouté à la main est verrouillé par défaut ; un cours existant garde son état.
  const { valeurs, lier, setValeurs } = useSaisie({ ...seance, verrouille: seance.id ? seance.verrouille : 1 });
  const qualifies = profs.filter((p) => p.statut === 'actif'
    && (p.matieres.some((m) => m.id === Number(valeurs.matiere_id)) || p.id === Number(valeurs.professeur_id)));

  function choisirMatiere(e) {
    const id = Number(e.target.value);
    const ligne = programme.find((l) => l.matiere_id === id);
    // Reprend le professeur qui assure déjà cette matière dans la classe.
    setValeurs((v) => ({ ...v, matiere_id: id, professeur_id: ligne?.professeur_actuel ?? ligne?.professeur_id ?? '' }));
  }

  return (
    <Formulaire
      titre={`${classe.nom}, ${JOURS[seance.jour].toLowerCase()} à ${params.creneaux[seance.creneau].debut}`}
      onFermer={onFermer}
      onValider={async () => { await api('edt.enregistrer', valeurs); await onChange(); }}
    >
      <div className="grille">
        <Champ label="Matière">
          <Choix value={valeurs.matiere_id ?? ''} onChange={choisirMatiere} required vide="Choisir" options={programme.map((l) => [l.matiere_id, l.matiere])} />
        </Champ>
        <Champ label="Professeur">
          <Choix {...lier('professeur_id')} vide="Sans professeur" options={qualifies.map((p) => [p.id, nomComplet(p)])} />
        </Champ>
      </div>
      <label className="case">
        <input type="checkbox" checked={!!valeurs.verrouille} onChange={(e) => setValeurs((v) => ({ ...v, verrouille: e.target.checked ? 1 : 0 }))} />
        Verrouiller : la génération automatique ne déplacera pas ce cours
      </label>
      {seance.id && (
        <Bouton
          variante="lien rouge"
          onClick={() => agir(async () => { await api('edt.supprimer', { id: seance.id }); await onChange(); }, 'Cours retiré')}
        >
          Retirer ce cours
        </Bouton>
      )}
    </Formulaire>
  );
}

function Generation({ verrous, onFermer, onGenere }) {
  const [conserver, setConserver] = useState(true);
  return (
    <Formulaire
      titre="Générer l’emploi du temps"
      libelle="Générer"
      onFermer={onFermer}
      onValider={async () => onGenere(await api('edt.generer', { conserver_verrous: conserver }))}
    >
      <p>
        Toutes les classes sont planifiées ensemble à partir de leur programme, des matières et des
        disponibilités des professeurs. L’emploi du temps actuel sera remplacé.
      </p>
      {verrous > 0 && (
        <label className="case">
          <input type="checkbox" checked={conserver} onChange={(e) => setConserver(e.target.checked)} />
          Garder les {verrous} cours verrouillés à leur place
        </label>
      )}
    </Formulaire>
  );
}

export default function EmploiDuTemps() {
  const { params, agir, confirmer, exporter } = useApp();
  const seances = useDonnees('edt.lister');
  const classes = useDonnees('classes.lister');
  const profs = useDonnees('professeurs.lister');
  const [vue, setVue] = useState('classe');
  const [choisi, setChoisi] = useState({ classe: null, prof: null });
  const [edition, setEdition] = useState(null);
  const [generation, setGeneration] = useState(false);
  const [bilan, setBilan] = useState(null);
  const [glisse, setGlisse] = useState(null);
  if (!seances.data || !classes.data || !profs.data) return seances.erreur ? <p className="erreur">{seances.erreur}</p> : null;

  const liste = vue === 'classe' ? classes.data : profs.data.filter((p) => p.statut === 'actif');
  const element = liste.find((x) => x.id === choisi[vue]) ?? liste[0];
  const cle = vue === 'classe' ? 'classe_id' : 'professeur_id';
  const nom = (x) => (vue === 'classe' ? x.nom : nomComplet(x));
  const miennes = element ? seances.data.filter((s) => s[cle] === element.id) : [];
  const recharger = () => Promise.all([seances.recharger(), classes.recharger(), profs.recharger()]);

  async function ouvrir(jour, creneau, seance) {
    await agir(async () => {
      const programme = await api('programme.lire', { classe_id: element.id });
      for (const l of programme) {
        l.professeur_actuel = seances.data.find((s) => s.classe_id === element.id && s.matiere_id === l.matiere_id)?.professeur_id;
      }
      setEdition({ programme, seance: seance ?? { classe_id: element.id, jour, creneau } });
    });
  }

  async function deposer(jour, creneau) {
    if (!glisse) return;
    setGlisse(null);
    await agir(async () => { await api('edt.deplacer', { id: glisse, jour, creneau }); await recharger(); });
  }

  async function vider() {
    if (await confirmer({ titre: 'Vider l’emploi du temps ?', message: 'Tous les cours, y compris verrouillés, seront retirés.', libelle: 'Vider', danger: true })) {
      await agir(async () => { await api('edt.vider'); setBilan(null); await recharger(); }, 'Emploi du temps vidé');
    }
  }

  const grille = (x) => ({ titre: nom(x), vue, seances: seances.data.filter((s) => s[cle] === x.id) });
  const planifies = liste.filter((x) => seances.data.some((s) => s[cle] === x.id));

  // Heures du programme comparées aux heures placées pour la classe affichée.
  const resume = vue === 'classe' && element ? `${miennes.length} h placées sur ${element.heures} h au programme` : `${miennes.length} h par semaine`;

  return (
    <>
      <EnTete titre="Emploi du temps" resume={element ? `${nom(element)} : ${resume}` : undefined}>
        <BoutonPdf disabled={!miennes.length} onClick={() => exporter(emploisDuTemps(params, [grille(element)], `Emploi du temps ${nom(element)}`))}>Imprimer cette grille</BoutonPdf>
        <BoutonPdf disabled={!planifies.length} onClick={() => exporter(emploisDuTemps(params, planifies.map(grille), vue === 'classe' ? 'Emplois du temps des classes' : 'Emplois du temps des professeurs'))}>
          {vue === 'classe' ? 'Toutes les classes' : 'Tous les professeurs'}
        </BoutonPdf>
        <Bouton variante="primaire" icone={Wand2} onClick={() => setGeneration(true)}>Générer automatiquement</Bouton>
      </EnTete>

      <div className="filtres">
        <Onglets valeur={vue} onChange={setVue} options={[['classe', 'Par classe'], ['prof', 'Par professeur']]} />
        {element && (
          <Choix
            aria-label={vue === 'classe' ? 'Classe' : 'Professeur'}
            value={element.id}
            onChange={(e) => setChoisi((c) => ({ ...c, [vue]: Number(e.target.value) }))}
            options={liste.map((x) => [x.id, nom(x)])}
          />
        )}
        <span className="pousse aide">{vue === 'classe' ? 'Glissez un cours pour le déplacer, cliquez sur une case pour la modifier.' : 'Les modifications se font dans la vue par classe.'}</span>
        <Bouton icone={Eraser} disabled={!seances.data.length} onClick={vider}>Vider</Bouton>
      </div>

      {bilan && (
        <div className={`bilan-generation ${bilan.nonPlaces.length ? 'incomplet' : ''}`} role="status">
          <strong>{bilan.places} cours placés sur {bilan.demandes}.</strong>
          {bilan.nonPlaces.length > 0 && (
            <ul>
              {bilan.nonPlaces.map((n) => (
                <li key={`${n.classe_id}-${n.matiere_id}-${n.motif}`}>{n.classe}, {n.matiere} : {n.heures} h non placée(s). {n.motif}.</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!element ? (
        <Vide titre={vue === 'classe' ? 'Aucune classe' : 'Aucun professeur actif'}>
          <p>Créez les classes, leur programme et les professeurs, puis lancez la génération.</p>
        </Vide>
      ) : (
        <div className="panneau sans-marge defilement">
          <GrilleSemaine
            params={params}
            classe="emploi"
            cellule={(jour, creneau, ferme) => {
              if (ferme) return <td className="ferme" />;
              const s = miennes.find((x) => x.jour === jour && x.creneau === creneau);
              const indisponible = vue === 'prof' && element.indisponibilites.includes(`${jour}-${creneau}`);
              const editable = vue === 'classe';
              const contenu = s && (
                <>
                  <strong>{s.matiere}</strong>
                  <span>{vue === 'classe' ? [s.prof_nom, s.prof_prenom].filter(Boolean).join(' ') || 'Sans professeur' : s.classe}</span>
                  {s.salle && <small>{s.salle}</small>}
                  {s.verrouille === 1 && <Lock size={12} aria-label="Verrouillé" />}
                </>
              );
              return (
                <td
                  className={indisponible ? 'indisponible' : ''}
                  onDragOver={editable && glisse ? (e) => e.preventDefault() : undefined}
                  onDrop={editable ? (e) => { e.preventDefault(); deposer(jour, creneau); } : undefined}
                >
                  {editable ? (
                    <button
                      type="button"
                      className={s ? 'cours' : 'libre'}
                      style={s ? { '--couleur': s.couleur } : undefined}
                      draggable={!!s}
                      onDragStart={(e) => { e.dataTransfer.setData('text/plain', String(s.id)); setGlisse(s.id); }}
                      onDragEnd={() => setGlisse(null)}
                      onClick={() => ouvrir(jour, creneau, s)}
                      aria-label={s ? undefined : `Ajouter un cours le ${JOURS[jour]} à ${params.creneaux[creneau].debut}`}
                    >
                      {contenu || '+'}
                    </button>
                  ) : s ? <div className="cours" style={{ '--couleur': s.couleur }}>{contenu}</div>
                    : indisponible && <span className="aide">Indisponible</span>}
                </td>
              );
            }}
          />
        </div>
      )}

      {edition && (
        <FormSeance
          seance={edition.seance}
          programme={edition.programme}
          classe={element}
          profs={profs.data}
          onFermer={() => setEdition(null)}
          onChange={async () => { await recharger(); setEdition(null); }}
        />
      )}
      {generation && (
        <Generation
          verrous={seances.data.filter((s) => s.verrouille).length}
          onFermer={() => setGeneration(false)}
          onGenere={async (resultat) => { await recharger(); setBilan(resultat); setGeneration(false); }}
        />
      )}
    </>
  );
}
