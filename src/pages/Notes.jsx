import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonIcone, Tableau, Choix, Champ, Formulaire, Modale, Onglets, Vide, useSaisie,
} from '../components/ui.jsx';
import { aujourdHui } from '../../electron/shared/constants.js';
import { dateCourte, nomComplet } from '../lib/format.js';

const PERIODES = ['Trimestre 1', 'Trimestre 2', 'Trimestre 3', 'Annuel'];

function moyenneText(moyenne) {
  return moyenne == null ? '-' : `${moyenne.toFixed(2).replace('.', ',')} / 20`;
}

function FormEvaluation({ evaluation, classes, matieres, onFermer, onEnregistre }) {
  const { valeurs, lier } = useSaisie({
    nature: 'evaluation',
    periode: 'Trimestre 1',
    date_evaluation: aujourdHui(),
    bareme: 20,
    coefficient: 1,
    ...evaluation,
  });
  return (
    <Formulaire
      titre={evaluation.id ? 'Modifier l’évaluation' : 'Nouvelle évaluation'}
      onFermer={onFermer}
      onValider={async () => {
        await api('notes.evaluation.enregistrer', valeurs);
        await onEnregistre();
      }}
    >
      <div className="grille">
        <Champ label="Classe *">
          <Choix {...lier('classe_id')} required vide="Choisir une classe" options={classes.map((c) => [c.id, c.nom])} />
        </Champ>
        <Champ label="Matière *">
          <Choix {...lier('matiere_id')} required vide="Choisir une matière" options={matieres.map((m) => [m.id, m.nom])} />
        </Champ>
        <Champ label="Période">
          <Choix {...lier('periode')} options={PERIODES.map((p) => [p, p])} />
        </Champ>
        <Champ label="Type">
          <Choix {...lier('nature')} options={[['evaluation', 'Évaluation'], ['examen', 'Examen']]} />
        </Champ>
        <Champ label="Titre *"><input {...lier('titre')} required placeholder="Devoir surveillé 1" autoFocus /></Champ>
        <Champ label="Date *"><input type="date" {...lier('date_evaluation')} required /></Champ>
        <Champ label="Barème"><input type="number" min="1" max="1000" step="0.5" {...lier('bareme')} /></Champ>
        <Champ label="Coefficient"><input type="number" min="0.1" max="100" step="0.1" {...lier('coefficient')} /></Champ>
      </div>
    </Formulaire>
  );
}

function BulletinEleve({ eleve, periode, classeLignes, onFermer, onEnregistre }) {
  const { notifier } = useApp();
  const { data, erreur } = useDonnees('notes.eleve.bulletin', { eleve_id: eleve.id, periode });
  const [lignes, setLignes] = useState([]);

  useEffect(() => {
    if (data) setLignes(data.evaluations.map((evaluation) => ({
      evaluation_id: evaluation.id,
      slot_key: evaluation.slot_key,
      defaut: evaluation.defaut,
      matiere_id: evaluation.matiere_id,
      nature: evaluation.nature,
      slot_index: evaluation.slot_index,
      note: evaluation.note ?? '',
      appreciation: evaluation.appreciation ?? '',
    })));
  }, [data]);

  if (!data) {
    return (
      <Modale titre={`Bulletin de ${nomComplet(eleve)}`} onFermer={onFermer}>
        {erreur ? <p className="erreur">{erreur}</p> : <p>Chargement du bulletin…</p>}
      </Modale>
    );
  }

  const modifier = (index, champ, valeur) => setLignes((actuelles) => actuelles.map((ligne, i) => (
    i === index ? { ...ligne, [champ]: valeur } : ligne
  )));
  const indexEvaluation = (cle) => data.evaluations.findIndex((evaluation) => evaluation.slot_key === cle);
  const moyenneMatiere = (matiereId) => {
    let total = 0;
    let coefficients = 0;
    data.evaluations.forEach((evaluation, i) => {
      if (evaluation.matiere_id !== matiereId || lignes[i]?.note === '') return;
      const note = Number(lignes[i]?.note);
      if (!Number.isFinite(note)) return;
      total += (note * 20 / evaluation.bareme) * evaluation.coefficient;
      coefficients += evaluation.coefficient;
    });
    return { moyenne: coefficients ? total / coefficients : null, coefficients };
  };
  let totalGeneral = 0;
  let coefficientsGeneraux = 0;
  data.matieres.forEach((matiere) => {
    const { moyenne, coefficients } = moyenneMatiere(matiere.matiere_id);
    if (moyenne == null) return;
    totalGeneral += moyenne * coefficients;
    coefficientsGeneraux += coefficients;
  });
  const moyenneGenerale = coefficientsGeneraux ? totalGeneral / coefficientsGeneraux : null;
  const nombreText = (valeur) => valeur == null ? '-' : valeur.toFixed(2).replace('.', ',');
  const rangMatiere = (matiereId, moyenne) => {
    if (moyenne == null) return null;
    const resultats = classeLignes
      .map((ligne) => ({
        id: ligne.id,
        moyenne: ligne.id === eleve.id
          ? moyenne
          : ligne.moyennes.find((m) => m.matiere_id === matiereId)?.moyenne,
      }))
      .filter((ligne) => ligne.moyenne != null)
      .sort((a, b) => b.moyenne - a.moyenne);
    return resultats.findIndex((ligne) => ligne.id === eleve.id) + 1;
  };

  return (
    <Formulaire
      large
      titre={`Bulletin de ${nomComplet(eleve)} — ${periode}`}
      libelle="Enregistrer le bulletin"
      onFermer={onFermer}
      onValider={async () => {
        await api('notes.eleve.enregistrer', { eleve_id: eleve.id, periode, lignes });
        await onEnregistre();
        notifier('Bulletin enregistré');
      }}
    >
      <p className="aide">{eleve.classe} · Matricule {eleve.matricule}</p>
      {data.matieres.length ? (
        <>
          <div className="defilement">
            <table className="saisie bulletin-eleve-grille">
              <thead>
                <tr>
                  <th>Matière</th>
                  <th>SEQ1</th>
                  <th>SEQ2</th>
                  <th>COMP</th>
                  <th>MOY</th>
                  <th>COEF</th>
                  <th>TOTAL</th>
                  <th>RANG</th>
                  <th>Appréciation</th>
                </tr>
              </thead>
              <tbody>
                {data.matieres.map((matiere) => {
                  const evaluation1 = matiere.evaluations.find((e) => e.nature === 'evaluation' && e.slot_index === 1);
                  const evaluation2 = matiere.evaluations.find((e) => e.nature === 'evaluation' && e.slot_index === 2);
                  const examen = matiere.evaluations.find((e) => e.nature === 'examen' && e.slot_index === 1);
                  const evaluations = [evaluation1, evaluation2, examen];
                  const indicies = evaluations.map((evaluation) => evaluation ? indexEvaluation(evaluation.slot_key) : -1);
                  const { moyenne, coefficients } = moyenneMatiere(matiere.matiere_id);
                  const rang = rangMatiere(matiere.matiere_id, moyenne);
                  const indexAppreciation = indicies.find((index) => index >= 0);
                  return (
                    <tr key={matiere.matiere_id}>
                      <td><strong>{matiere.matiere}</strong></td>
                      {evaluations.map((evaluation, slot) => {
                        const index = indicies[slot];
                        if (!evaluation || index < 0) return <td key={slot} className="centre">-</td>;
                        const valeur = lignes[index]?.note ?? '';
                        const note = Number(valeur);
                        const auDessus = valeur !== '' && Number.isFinite(note) && note / evaluation.bareme > 0.5;
                        const enDessous = valeur !== '' && Number.isFinite(note) && note / evaluation.bareme < 0.5;
                        return (
                          <td key={slot} className="centre">
                            <input
                              className={auDessus ? 'note-superieure' : enDessous ? 'note-inferieure' : ''}
                              type="number"
                              min="0"
                              max={evaluation.bareme}
                              step="0.25"
                              placeholder="-"
                              value={valeur}
                              onChange={(e) => modifier(index, 'note', e.target.value)}
                              aria-label={`${evaluation.libelle}, ${matiere.matiere}, note sur ${evaluation.bareme}`}
                            />
                          </td>
                        );
                      })}
                      <td className="centre">{moyenneText(moyenne)}</td>
                      <td className="centre">{coefficients || '-'}</td>
                      <td className="centre">{coefficients ? nombreText(moyenne * coefficients) : '-'}</td>
                      <td className="centre">{rang ? `${rang} / ${classeLignes.length}` : '-'}</td>
                      <td>
                        {indexAppreciation >= 0 ? (
                          <input
                            className="appreciation"
                            placeholder="-"
                            value={lignes[indexAppreciation]?.appreciation ?? ''}
                            onChange={(e) => modifier(indexAppreciation, 'appreciation', e.target.value)}
                            aria-label={`Appréciation ${matiere.matiere}`}
                          />
                        ) : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="bulletin-moyenne">
            Moyenne générale : <strong>{moyenneText(moyenneGenerale)}</strong>
            <span className="aide"> · Rang : calculé parmi les élèves ayant une moyenne · Vert : au-dessus de 10/20 · Rouge : en dessous de 10/20</span>
          </p>
        </>
      ) : <Vide titre="Aucune matière pour cette période"><p>Ajoutez les matières au programme de la classe.</p></Vide>}
    </Formulaire>
  );
}

function SaisieNotes({ evaluation, onFermer, onEnregistre }) {
  const { data, recharger, erreur } = useDonnees('notes.notes.lire', { evaluation_id: evaluation.id });
  const [lignes, setLignes] = useState([]);

  useEffect(() => {
    if (data) setLignes(data.eleves.map((e) => ({ eleve_id: e.id, note: e.note ?? '', appreciation: e.appreciation ?? '' })));
  }, [data]);

  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!data) return null;

  const modifier = (i, champ, valeur) => setLignes((l) => l.map((ligne, j) => j === i ? { ...ligne, [champ]: valeur } : ligne));
  return (
    <Formulaire
      large
      titre={`${evaluation.titre} — ${evaluation.matiere}`}
      libelle="Enregistrer les notes"
      onFermer={onFermer}
      onValider={async () => {
        await api('notes.notes.enregistrer', { evaluation_id: evaluation.id, lignes });
        await recharger();
        await onEnregistre();
      }}
    >
      <p className="aide">
        {evaluation.classe} · {evaluation.periode} · barème sur {evaluation.bareme} · coefficient {evaluation.coefficient}
      </p>
      <div className="defilement">
        <table className="saisie grille-notes">
          <thead><tr><th>Élève</th><th>Note / {evaluation.bareme}</th><th>Appréciation</th></tr></thead>
          <tbody>
            {lignes.map((ligne, i) => {
              const eleve = data.eleves[i];
              return (
                <tr key={ligne.eleve_id}>
                  <td><strong>{eleve.nom}</strong> {eleve.prenom}<br /><small>{eleve.matricule}</small></td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      max={evaluation.bareme}
                      step="0.25"
                      value={ligne.note}
                      onChange={(e) => modifier(i, 'note', e.target.value)}
                      aria-label={`Note de ${nomComplet(eleve)}`}
                    />
                  </td>
                  <td>
                    <input
                      className="appreciation"
                      value={ligne.appreciation}
                      onChange={(e) => modifier(i, 'appreciation', e.target.value)}
                      aria-label={`Appréciation de ${nomComplet(eleve)}`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Formulaire>
  );
}

export default function Notes() {
  const { agir, confirmer } = useApp();
  const classes = useDonnees('classes.lister');
  const matieres = useDonnees('matieres.lister');
  const [onglet, setOnglet] = useState('evaluations');
  const [classe, setClasse] = useState('');
  const [periode, setPeriode] = useState('Trimestre 1');
  const [matiere, setMatiere] = useState('');
  const [edition, setEdition] = useState(null);
  const [saisie, setSaisie] = useState(null);
  const [bulletinEleve, setBulletinEleve] = useState(null);
  const evaluations = useDonnees('notes.evaluations.lister', { classe_id: classe, periode, matiere_id: matiere });
  const bulletin = useDonnees('notes.bulletin', { classe_id: classe, periode });

  if (!classes.data || !matieres.data) return null;

  async function supprimerEvaluation(evaluation) {
    const ok = await confirmer({
      titre: `Supprimer « ${evaluation.titre} » ?`,
      message: 'Toutes les notes enregistrées pour cette évaluation seront aussi supprimées.',
      libelle: 'Supprimer',
      danger: true,
    });
    if (ok) await agir(async () => {
      await api('notes.evaluation.supprimer', { id: evaluation.id });
      await evaluations.recharger();
    }, 'Évaluation supprimée');
  }

  const bulletinColumns = bulletin.data ? [
    { titre: 'Élève', rendu: (e) => <><strong>{e.nom}</strong> {e.prenom}</> },
    ...bulletin.data.matieres.flatMap((m) => [
      ...m.evaluations.map((evaluation) => ({
        titre: `${m.nom} · ${evaluation.libelle}`,
        classe: 'centre',
        rendu: (e) => moyenneText(e.notes_evaluations[evaluation.cle]),
      })),
      {
        titre: `${m.nom} · Moyenne`,
        classe: 'centre',
        rendu: (e) => moyenneText(e.moyennes.find((x) => x.matiere_id === m.id)?.moyenne),
      },
    ]),
    { titre: 'Moyenne générale', classe: 'droite', rendu: (e) => <strong>{moyenneText(e.moyenne_generale)}</strong> },
  ] : [];

  return (
    <>
      <EnTete titre="Notes et moyennes" resume="Évaluations, saisie des notes et moyennes par période">
        {onglet === 'evaluations' && (
          <Bouton
            variante="primaire"
            icone={Plus}
            onClick={() => setEdition({
              classe_id: classe || (classes.data[0]?.id ?? ''),
              matiere_id: matiere || (matieres.data[0]?.id ?? ''),
              periode,
            })}
          >
            Nouvelle évaluation
          </Bouton>
        )}
      </EnTete>

      <div className="filtres">
        <Choix
          aria-label="Classe"
          value={classe}
          onChange={(e) => setClasse(e.target.value)}
          vide="Toutes les classes"
          options={classes.data.map((c) => [c.id, c.nom])}
        />
        <Choix aria-label="Période" value={periode} onChange={(e) => setPeriode(e.target.value)} options={PERIODES.map((p) => [p, p])} />
        {onglet === 'evaluations' && (
          <Choix
            aria-label="Matière"
            value={matiere}
            onChange={(e) => setMatiere(e.target.value)}
            vide="Toutes les matières"
            options={matieres.data.map((m) => [m.id, m.nom])}
          />
        )}
      </div>

      <Onglets valeur={onglet} onChange={setOnglet} options={[['evaluations', 'Évaluations'], ['bulletin', 'Bulletins']]} />

      {onglet === 'evaluations' ? (
        <Tableau
          lignes={evaluations.data ?? []}
          onLigne={setSaisie}
          vide={<Vide titre="Aucune évaluation"><p>Créez une évaluation, puis saisissez les notes des élèves.</p></Vide>}
          colonnes={[
            { titre: 'Date', rendu: (e) => dateCourte(e.date_evaluation) },
            { titre: 'Classe', rendu: (e) => e.classe },
            { titre: 'Matière', rendu: (e) => e.matiere },
            { titre: 'Type', rendu: (e) => e.nature === 'examen' ? 'Examen' : 'Évaluation' },
            { titre: 'Évaluation', rendu: (e) => <strong>{e.titre}</strong> },
            { titre: 'Période', rendu: (e) => e.periode },
            { titre: 'Barème', classe: 'centre', rendu: (e) => `${e.bareme}` },
            { titre: 'Coeff.', classe: 'centre', rendu: (e) => e.coefficient },
            { titre: 'Notes', classe: 'centre', rendu: (e) => e.notes_saisies },
            {
              titre: 'Actions',
              classe: 'droite',
              rendu: (e) => (
                <div onClick={(event) => event.stopPropagation()} className="actions-ligne">
                  <BoutonIcone icone={Trash2} libelle="Supprimer l’évaluation" variante="danger" onClick={() => supprimerEvaluation(e)} />
                </div>
              ),
            },
          ]}
        />
      ) : (
        !classe ? (
          <Vide titre="Choisissez une classe"><p>Le bulletin se calcule pour une classe donnée.</p></Vide>
        ) : (
          <Tableau
            lignes={bulletin.data?.lignes ?? []}
            onLigne={setBulletinEleve}
            vide={<Vide titre="Aucun bulletin disponible"><p>Saisissez d’abord des évaluations et des notes.</p></Vide>}
            colonnes={bulletinColumns}
          />
        )
      )}

      {edition && (
        <FormEvaluation
          evaluation={edition}
          classes={classes.data}
          matieres={matieres.data}
          onFermer={() => setEdition(null)}
          onEnregistre={async () => { await evaluations.recharger(); setEdition(null); }}
        />
      )}
      {saisie && (
        <SaisieNotes
          evaluation={saisie}
          onFermer={() => setSaisie(null)}
          onEnregistre={async () => { await evaluations.recharger(); setSaisie(null); }}
        />
      )}
      {bulletinEleve && (
        <BulletinEleve
          eleve={bulletinEleve}
          periode={periode}
          classeLignes={bulletin.data?.lignes ?? []}
          onFermer={() => setBulletinEleve(null)}
          onEnregistre={async () => {
            await bulletin.recharger();
            setBulletinEleve(null);
          }}
        />
      )}
    </>
  );
}
