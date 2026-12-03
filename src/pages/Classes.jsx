import { useState } from 'react';
import { Plus, BookOpen, ArrowRightLeft, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonIcone, Tableau, Choix, Champ, Formulaire, Onglets, ActionsLigne, Vide, useSaisie,
} from '../components/ui.jsx';
import { NIVEAUX, CYCLES, cycleDe } from '../../electron/shared/constants.js';
import { argent, nomComplet } from '../lib/format.js';

function FormClasse({ classe, onFermer, onEnregistre }) {
  const { params } = useApp();
  const { valeurs, lier } = useSaisie({ niveau: '6e', frais_mensuel: 0, frais_inscription: 0, ...classe });
  return (
    <Formulaire
      titre={classe.id ? 'Modifier la classe' : 'Nouvelle classe'}
      onFermer={onFermer}
      onValider={async () => { await api('classes.enregistrer', valeurs); await onEnregistre(); }}
    >
      <div className="grille">
        <Champ label="Nom de la classe *"><input {...lier('nom')} placeholder="6ème A" required autoFocus /></Champ>
        <Champ label="Niveau"><Choix {...lier('niveau')} options={NIVEAUX.map((n) => [n.code, `${n.libelle} (${CYCLES[n.cycle]})`])} /></Champ>
        <Champ label="Série"><input {...lier('serie')} placeholder="A, C, D…" /></Champ>
        <Champ label="Salle"><input {...lier('salle')} /></Champ>
        <Champ label={`Écolage mensuel (${params.monnaie})`}><input type="number" min="0" {...lier('frais_mensuel')} /></Champ>
        <Champ label={`Droit d’inscription (${params.monnaie})`}><input type="number" min="0" {...lier('frais_inscription')} /></Champ>
      </div>
    </Formulaire>
  );
}

function FormProgramme({ classe, classes, matieres, profs, initial, onFermer, onEnregistre }) {
  const { agir, params } = useApp();
  const [lignes, setLignes] = useState(initial);
  const modifier = (i, champ, valeur) => setLignes((l) => l.map((x, j) => (j === i ? { ...x, [champ]: valeur } : x)));
  const total = lignes.reduce((s, l) => s + (Number(l.heures) || 0), 0);
  const ouverts = params.jours.length * params.creneaux.length
    - params.fermes.filter((c) => params.jours.includes(Number(c.split('-')[0]))).length;

  async function copier(id) {
    if (!id) return;
    await agir(async () => {
      const source = await api('programme.lire', { classe_id: id });
      setLignes(source.map(({ matiere_id: m, heures, professeur_id: p }) => ({ matiere_id: m, heures, professeur_id: p })));
    }, 'Programme copié, pensez à enregistrer');
  }

  return (
    <Formulaire
      large
      titre={`Programme de la ${classe.nom}`}
      onFermer={onFermer}
      onValider={async () => { await api('programme.enregistrer', { classe_id: classe.id, lignes }); await onEnregistre(); }}
    >
      <Champ label="Copier le programme d’une autre classe">
        <Choix value="" onChange={(e) => copier(e.target.value)} vide="Choisir une classe" options={classes.filter((c) => c.id !== classe.id && c.heures).map((c) => [c.id, c.nom])} />
      </Champ>
      <table className="saisie">
        <thead><tr><th>Matière</th><th>Heures / semaine</th><th>Professeur</th><th><span className="lecteur">Retirer</span></th></tr></thead>
        <tbody>
          {lignes.map((l, i) => {
            const qualifies = profs.filter((p) => p.statut === 'actif'
              && (p.matieres.some((m) => m.id === Number(l.matiere_id)) || p.id === Number(l.professeur_id)));
            return (
              <tr key={i}>
                <td><Choix aria-label="Matière" required value={l.matiere_id ?? ''} onChange={(e) => modifier(i, 'matiere_id', e.target.value)} vide="Choisir" options={matieres.map((m) => [m.id, m.nom])} /></td>
                <td><input aria-label="Heures par semaine" type="number" min="1" max="20" required value={l.heures} onChange={(e) => modifier(i, 'heures', e.target.value)} /></td>
                <td><Choix aria-label="Professeur" value={l.professeur_id ?? ''} onChange={(e) => modifier(i, 'professeur_id', e.target.value)} vide="Attribution automatique" options={qualifies.map((p) => [p.id, nomComplet(p)])} /></td>
                <td><BoutonIcone icone={X} libelle="Retirer cette matière" onClick={() => setLignes((x) => x.filter((_, j) => j !== i))} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="entre">
        <Bouton icone={Plus} onClick={() => setLignes((l) => [...l, { matiere_id: '', heures: 2, professeur_id: '' }])}>Ajouter une matière</Bouton>
        <span className={total > ouverts ? 'rouge' : ''}>{total} h par semaine pour {ouverts} créneaux ouverts</span>
      </div>
    </Formulaire>
  );
}

function FormTransfert({ classe, classes, onFermer, onFait }) {
  const { notifier } = useApp();
  const [destination, setDestination] = useState('');
  return (
    <Formulaire
      titre={`Transférer les élèves de la ${classe.nom}`}
      libelle="Transférer"
      onFermer={onFermer}
      onValider={async () => {
        if (!destination) throw new Error('Choisissez la classe d’arrivée.');
        const n = await api('classes.transferer', { source: classe.id, destination });
        notifier(`${n} élève(s) transféré(s)`);
        await onFait();
      }}
    >
      <p>Les {classe.effectif} élève(s) inscrit(s) changeront de classe, par exemple lors du passage à l’année supérieure.</p>
      <Champ label="Classe d’arrivée">
        <Choix value={destination} onChange={(e) => setDestination(e.target.value)} vide="Choisir" options={classes.filter((c) => c.id !== classe.id).map((c) => [c.id, c.nom])} />
      </Champ>
    </Formulaire>
  );
}

function FormMatiere({ matiere, onFermer, onEnregistre }) {
  const { valeurs, lier } = useSaisie({ couleur: '#2457a6', ...matiere });
  return (
    <Formulaire
      titre={matiere.id ? 'Modifier la matière' : 'Nouvelle matière'}
      onFermer={onFermer}
      onValider={async () => { await api('matieres.enregistrer', valeurs); await onEnregistre(); }}
    >
      <div className="grille">
        <Champ label="Nom *"><input {...lier('nom')} required autoFocus /></Champ>
        <Champ label="Abréviation"><input {...lier('code')} maxLength="8" /></Champ>
        <Champ label="Couleur à l’emploi du temps"><input type="color" {...lier('couleur')} /></Champ>
      </div>
    </Formulaire>
  );
}

export default function Classes() {
  const { params, agir, confirmer, allerA } = useApp();
  const classes = useDonnees('classes.lister');
  const matieres = useDonnees('matieres.lister');
  const profs = useDonnees('professeurs.lister');
  const [onglet, setOnglet] = useState('classes');
  const [fenetre, setFenetre] = useState(null);
  if (!classes.data || !matieres.data || !profs.data) return classes.erreur ? <p className="erreur">{classes.erreur}</p> : null;

  const recharger = () => Promise.all([classes.recharger(), matieres.recharger()]);
  const fermer = () => setFenetre(null);
  const enregistre = async () => { await recharger(); fermer(); };

  async function supprimer(type, element, message) {
    if (await confirmer({ titre: `Supprimer « ${element.nom} » ?`, message, libelle: 'Supprimer', danger: true })) {
      await agir(async () => { await api(`${type}.supprimer`, { id: element.id }); await recharger(); }, 'Suppression effectuée');
    }
  }

  async function ouvrirProgramme(classe) {
    await agir(async () => {
      const initial = await api('programme.lire', { classe_id: classe.id });
      setFenetre({ type: 'programme', classe, initial });
    });
  }

  return (
    <>
      <EnTete titre="Classes et matières" resume={`${classes.data.length} classes, ${matieres.data.length} matières`}>
        <Bouton variante="primaire" icone={Plus} onClick={() => setFenetre({ type: onglet === 'classes' ? 'classe' : 'matiere', element: {} })}>
          {onglet === 'classes' ? 'Nouvelle classe' : 'Nouvelle matière'}
        </Bouton>
      </EnTete>
      <Onglets valeur={onglet} onChange={setOnglet} options={[['classes', 'Classes'], ['matieres', 'Matières']]} />

      {onglet === 'classes' ? (
        <Tableau
          lignes={classes.data}
          onLigne={ouvrirProgramme}
          vide={<Vide titre="Aucune classe"><p>Créez les matières, puis les classes et leur programme.</p></Vide>}
          colonnes={[
            { titre: 'Classe', rendu: (c) => <strong>{c.nom}</strong> },
            { titre: 'Cycle', rendu: (c) => CYCLES[cycleDe(c.niveau)] },
            { titre: 'Série', rendu: (c) => c.serie },
            { titre: 'Salle', rendu: (c) => c.salle },
            { titre: 'Élèves', classe: 'centre', rendu: (c) => <Bouton variante="lien" onClick={(e) => { e.stopPropagation(); allerA('eleves', { classe: c.id }); }}>{c.effectif}</Bouton> },
            { titre: 'Programme', classe: 'centre', rendu: (c) => (c.heures ? `${c.heures} h` : <span className="rouge">à définir</span>) },
            { titre: 'Écolage / mois', classe: 'droite', rendu: (c) => argent(c.frais_mensuel, params.monnaie) },
            { titre: 'Inscription', classe: 'droite', rendu: (c) => argent(c.frais_inscription, params.monnaie) },
            {
              titre: 'Actions',
              classe: 'droite',
              rendu: (c) => (
                <ActionsLigne
                  onModifier={() => setFenetre({ type: 'classe', element: c })}
                  onSupprimer={() => supprimer('classes', c, 'Son programme et son emploi du temps seront effacés.')}
                >
                  <BoutonIcone icone={BookOpen} libelle="Programme" onClick={() => ouvrirProgramme(c)} />
                  <BoutonIcone icone={ArrowRightLeft} libelle="Transférer les élèves" disabled={!c.effectif} onClick={() => setFenetre({ type: 'transfert', element: c })} />
                </ActionsLigne>
              ),
            },
          ]}
        />
      ) : (
        <Tableau
          lignes={matieres.data}
          onLigne={(m) => setFenetre({ type: 'matiere', element: m })}
          vide={<Vide titre="Aucune matière" />}
          colonnes={[
            { titre: 'Matière', rendu: (m) => <span className="pastille" style={{ '--couleur': m.couleur }}>{m.nom}</span> },
            { titre: 'Abréviation', rendu: (m) => m.code },
            { titre: 'Professeurs', classe: 'centre', rendu: (m) => m.professeurs },
            { titre: 'Classes', classe: 'centre', rendu: (m) => m.classes },
            {
              titre: 'Actions',
              classe: 'droite',
              rendu: (m) => (
                <ActionsLigne
                  onModifier={() => setFenetre({ type: 'matiere', element: m })}
                  onSupprimer={() => supprimer('matieres', m, 'Elle sera retirée des programmes, des professeurs et de l’emploi du temps.')}
                />
              ),
            },
          ]}
        />
      )}

      {fenetre?.type === 'classe' && <FormClasse classe={fenetre.element} onFermer={fermer} onEnregistre={enregistre} />}
      {fenetre?.type === 'matiere' && <FormMatiere matiere={fenetre.element} onFermer={fermer} onEnregistre={enregistre} />}
      {fenetre?.type === 'transfert' && <FormTransfert classe={fenetre.element} classes={classes.data} onFermer={fermer} onFait={enregistre} />}
      {fenetre?.type === 'programme' && (
        <FormProgramme
          classe={fenetre.classe}
          initial={fenetre.initial}
          classes={classes.data}
          matieres={matieres.data}
          profs={profs.data}
          onFermer={fermer}
          onEnregistre={enregistre}
        />
      )}
    </>
  );
}
