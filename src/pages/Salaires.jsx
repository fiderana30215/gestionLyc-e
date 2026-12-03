import { useState } from 'react';
import { FileDown, Undo2, Calculator, Banknote } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonPdf, BoutonIcone, Tableau, Choix, Champ, Formulaire, ActionsLigne, Etiquette, Vide, useSaisie,
} from '../components/ui.jsx';
import { MODES_PAIEMENT, aujourdHui, libelleMois } from '../../electron/shared/constants.js';
import { moisDeLAgenda } from '../lib/calendrier.js';
import { nomComplet, argent, nombre, dateCourte } from '../lib/format.js';
import { fichesDePaie, etatDePaie } from '../pdf/finances.js';

function FormFiche({ fiche, onFermer, onEnregistre }) {
  const { params } = useApp();
  const { valeurs, lier } = useSaisie(fiche);
  const vacataire = fiche.type_contrat === 'vacataire';
  const base = vacataire ? Math.round((Number(valeurs.heures) || 0) * (Number(valeurs.taux_horaire) || 0)) : Number(valeurs.base) || 0;
  const brut = base + (Number(valeurs.primes) || 0);
  const cotisations = Math.round((brut * params.taux_cotisation) / 100);
  const net = brut - cotisations - (Number(valeurs.retenues) || 0);
  return (
    <Formulaire
      titre={`Fiche de ${nomComplet(fiche)}, ${libelleMois(fiche.mois).toLowerCase()}`}
      onFermer={onFermer}
      onValider={async () => { await api('salaires.modifier', valeurs); await onEnregistre(); }}
    >
      <div className="grille">
        {vacataire ? (
          <>
            <Champ label="Heures effectuées dans le mois"><input type="number" min="0" step="0.5" {...lier('heures')} /></Champ>
            <Champ label={`Taux horaire (${params.monnaie})`}><input type="number" min="0" {...lier('taux_horaire')} /></Champ>
          </>
        ) : <Champ label={`Salaire de base (${params.monnaie})`}><input type="number" min="0" {...lier('base')} /></Champ>}
        <Champ label="Primes et indemnités"><input type="number" min="0" {...lier('primes')} /></Champ>
        <Champ label="Autres retenues" aide="Avances, absences, impôt sur le revenu."><input type="number" min="0" {...lier('retenues')} /></Champ>
        <Champ label="Note" large><input {...lier('note')} /></Champ>
      </div>
      <dl className="bilan">
        <div><dt>Salaire brut</dt><dd>{argent(brut, params.monnaie)}</dd></div>
        <div><dt>Retenues sociales ({params.taux_cotisation} %)</dt><dd>{argent(cotisations, params.monnaie)}</dd></div>
        <div><dt>Net à payer</dt><dd className={net < 0 ? 'rouge' : ''}>{argent(net, params.monnaie)}</dd></div>
      </dl>
    </Formulaire>
  );
}

function FormPaiement({ fiches, onFermer, onPaye }) {
  const { params } = useApp();
  const [jour, setJour] = useState(aujourdHui());
  const [mode, setMode] = useState('');
  const total = fiches.reduce((s, f) => s + f.net, 0);
  return (
    <Formulaire
      titre="Enregistrer le paiement"
      libelle="Marquer comme payé"
      onFermer={onFermer}
      onValider={async () => { await api('salaires.payer', { ids: fiches.map((f) => f.id), date_paiement: jour, mode }); await onPaye(); }}
    >
      <p>
        {fiches.length === 1 ? nomComplet(fiches[0]) : `${fiches.length} professeurs`} :{' '}
        <strong>{argent(total, params.monnaie)}</strong>. Cette action enregistre le paiement dans les comptes ;
        elle n’envoie aucun argent.
      </p>
      <div className="grille">
        <Champ label="Date du paiement"><input type="date" value={jour} onChange={(e) => setJour(e.target.value)} /></Champ>
        <Champ label="Mode de paiement"><Choix value={mode} onChange={(e) => setMode(e.target.value)} vide="Celui de chaque professeur" options={MODES_PAIEMENT} /></Champ>
      </div>
    </Formulaire>
  );
}

export default function Salaires() {
  const { params, agir, confirmer, exporter } = useApp();
  const courant = aujourdHui().slice(0, 7);
  const choixMois = [...new Set([...moisDeLAgenda(params), courant])].sort();
  const [mois, setMois] = useState(courant);
  const { data, recharger, erreur } = useDonnees('salaires.lister', { mois });
  const [cochees, setCochees] = useState([]);
  const [edition, setEdition] = useState(null);
  const [paiement, setPaiement] = useState(null);
  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!data) return null;

  const total = data.reduce((s, f) => s + f.net, 0);
  const paye = data.filter((f) => f.statut === 'paye').reduce((s, f) => s + f.net, 0);
  const attente = data.filter((f) => f.statut === 'en_attente');
  const selection = attente.filter((f) => cochees.includes(f.id));

  const generer = (recalculer) => agir(async () => {
    const r = await api('salaires.generer', { mois, recalculer });
    await recharger();
    return r;
  }, (r) => (r.creees || r.majs
    ? `${r.creees} fiche(s) créée(s), ${r.majs} recalculée(s)`
    : 'Aucune fiche à créer : tous les professeurs actifs en ont déjà une'));

  async function annulerPaiement(f) {
    if (await confirmer({ titre: 'Annuler le paiement ?', message: `La fiche de ${nomComplet(f)} repassera en attente.`, libelle: 'Annuler le paiement', danger: true })) {
      await agir(async () => { await api('salaires.annulerPaiement', { id: f.id }); await recharger(); }, 'Paiement annulé');
    }
  }

  async function supprimer(f) {
    if (await confirmer({ titre: 'Supprimer cette fiche ?', message: `La fiche de ${nomComplet(f)} pour ${libelleMois(mois).toLowerCase()} sera effacée.`, libelle: 'Supprimer', danger: true })) {
      await agir(async () => { await api('salaires.supprimer', { id: f.id }); await recharger(); }, 'Fiche supprimée');
    }
  }

  return (
    <>
      <EnTete
        titre="Salaires des professeurs"
        resume={data.length ? `${argent(paye, params.monnaie)} payés sur ${argent(total, params.monnaie)}, ${attente.length} fiche(s) en attente` : 'La paie de ce mois n’est pas encore générée'}
      >
        <BoutonPdf disabled={!data.length} onClick={() => exporter(etatDePaie(params, data, mois))}>État de paie</BoutonPdf>
        <BoutonPdf disabled={!data.length} onClick={() => exporter(fichesDePaie(params, selection.length ? selection : data))}>
          {selection.length ? `Fiches sélectionnées (${selection.length})` : 'Toutes les fiches'}
        </BoutonPdf>
      </EnTete>
      <div className="filtres">
        <Choix aria-label="Mois de paie" value={mois} onChange={(e) => { setMois(e.target.value); setCochees([]); }} options={choixMois.map((m) => [m, libelleMois(m)])} />
        <Bouton variante={data.length ? '' : 'primaire'} icone={Calculator} onClick={() => generer(false)}>Générer la paie</Bouton>
        {attente.length > 0 && <Bouton onClick={() => generer(true)} title="Reprend les salaires et les heures actuels pour les fiches non payées">Recalculer les fiches en attente</Bouton>}
        <span className="pousse" />
        <Bouton variante="primaire" icone={Banknote} disabled={!selection.length} onClick={() => setPaiement(selection)}>
          Payer la sélection{selection.length ? ` (${selection.length})` : ''}
        </Bouton>
      </div>
      <Tableau
        lignes={data}
        parPage={50}
        vide={<Vide titre={`Pas de fiche pour ${libelleMois(mois).toLowerCase()}`}><p>« Générer la paie » crée une fiche pour chaque professeur actif. Les heures des vacataires viennent de l’emploi du temps.</p></Vide>}
        colonnes={[
          {
            titre: (
              <input
                type="checkbox"
                aria-label="Tout sélectionner"
                checked={attente.length > 0 && selection.length === attente.length}
                onChange={(e) => setCochees(e.target.checked ? attente.map((f) => f.id) : [])}
              />
            ),
            rendu: (f) => (
              <input
                type="checkbox"
                aria-label={`Sélectionner ${nomComplet(f)}`}
                disabled={f.statut === 'paye'}
                checked={cochees.includes(f.id) && f.statut !== 'paye'}
                onChange={(e) => setCochees((c) => (e.target.checked ? [...c, f.id] : c.filter((x) => x !== f.id)))}
              />
            ),
          },
          { titre: 'Professeur', rendu: (f) => <><strong>{f.nom}</strong> {f.prenom}</> },
          { titre: 'Contrat', rendu: (f) => (f.type_contrat === 'vacataire' ? `Vacataire, ${nombre(f.heures)} h` : 'Permanent') },
          { titre: 'Base', classe: 'droite', rendu: (f) => nombre(f.base) },
          { titre: 'Primes', classe: 'droite', rendu: (f) => nombre(f.primes) },
          { titre: 'Retenues', classe: 'droite', rendu: (f) => nombre(f.cotisations + f.retenues) },
          { titre: `Net (${params.monnaie})`, classe: 'droite', rendu: (f) => <strong>{nombre(f.net)}</strong> },
          {
            titre: 'Statut',
            rendu: (f) => (f.statut === 'paye'
              ? <Etiquette ton="vert">Payé le {dateCourte(f.date_paiement)}</Etiquette>
              : <Etiquette ton="jaune">En attente</Etiquette>),
          },
          {
            titre: 'Actions',
            classe: 'droite',
            rendu: (f) => (
              <ActionsLigne
                onModifier={f.statut === 'paye' ? undefined : () => setEdition(f)}
                onSupprimer={f.statut === 'paye' ? undefined : () => supprimer(f)}
              >
                {f.statut === 'paye'
                  ? <BoutonIcone icone={Undo2} libelle="Annuler le paiement" onClick={() => annulerPaiement(f)} />
                  : <BoutonIcone icone={Banknote} libelle="Payer" onClick={() => setPaiement([f])} />}
                <BoutonIcone icone={FileDown} libelle="Fiche de paie en PDF" onClick={() => exporter(fichesDePaie(params, [f]))} />
              </ActionsLigne>
            ),
          },
        ]}
      />
      {edition && <FormFiche fiche={edition} onFermer={() => setEdition(null)} onEnregistre={async () => { await recharger(); setEdition(null); }} />}
      {paiement && <FormPaiement fiches={paiement} onFermer={() => setPaiement(null)} onPaye={async () => { await recharger(); setPaiement(null); setCochees([]); }} />}
    </>
  );
}
