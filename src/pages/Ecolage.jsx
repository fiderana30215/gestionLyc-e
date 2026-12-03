import { useEffect, useRef, useState } from 'react';
import { Printer, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonPdf, BoutonIcone, Tableau, Recherche, Choix, Champ, Formulaire, Onglets, Vide,
} from '../components/ui.jsx';
import { MODES_PAIEMENT, aujourdHui, libelleMois, moisCourt } from '../../electron/shared/constants.js';
import { contient, nomComplet, argent, nombre, dateCourte } from '../lib/format.js';
import { recu, impayes, journal, registreEcolage } from '../pdf/finances.js';

const ETATS = { paye: 'Payé', partiel: 'Partiel', impaye: 'En retard', a_venir: 'À venir', exempt: 'Non dû' };

function Encaissement({ eleve, moisChoisi, onFermer, onChange }) {
  const { params, agir, confirmer, exporter } = useApp();
  const cases = [eleve.inscription, ...eleve.cases].filter((c) => c.du > 0 || c.paye > 0);
  const initial = () => {
    const cible = cases.find((c) => c.mois === moisChoisi && c.reste > 0)
      ?? cases.find((c) => c.reste > 0);
    return cible ? { [cible.mois]: cible.reste } : {};
  };
  const [choix, setChoix] = useState(initial);
  const [jour, setJour] = useState(aujourdHui());
  const [mode, setMode] = useState('Espèces');
  const [note, setNote] = useState('');
  const historique = useDonnees('ecolage.journal');
  const siens = historique.data?.filter((p) => p.eleve_id === eleve.id) ?? [];
  const total = Object.values(choix).reduce((s, v) => s + (Number(v) || 0), 0);

  const imprimer = (numero) => agir(async () => exporter(recu(params, await api('ecolage.recu', { recu: numero }))));

  async function annuler(p) {
    const ok = await confirmer({
      titre: 'Annuler ce paiement ?',
      message: `${libelleMois(p.mois)} : ${argent(p.montant, params.monnaie)} (reçu ${p.recu}) sera retiré des comptes.`,
      libelle: 'Annuler le paiement',
      danger: true,
    });
    if (!ok) return;
    await agir(async () => {
      await api('ecolage.annuler', { id: p.id });
      await Promise.all([historique.recharger(), onChange()]);
    }, 'Paiement annulé');
  }

  return (
    <Formulaire
      large
      titre={`Écolage de ${nomComplet(eleve)} (${eleve.classe})`}
      libelle={total ? `Encaisser ${argent(total, params.monnaie)}` : 'Encaisser'}
      onFermer={onFermer}
      onValider={async () => {
        const lignes = Object.entries(choix).map(([mois, montant]) => ({ mois, montant }));
        const numero = await api('ecolage.encaisser', {
          eleve_id: eleve.id, date_paiement: jour, mode, note, lignes,
        });
        setChoix({});
        setNote('');
        await Promise.all([historique.recharger(), onChange()]);
        await imprimer(numero);
      }}
    >
      <p className="aide">
        Mensualité : {argent(eleve.mensualite, params.monnaie)}{eleve.reduction ? ` (réduction de ${eleve.reduction} % comprise)` : ''}.
        Cochez un ou plusieurs mois ; le reçu s’enregistre en PDF après l’encaissement.
      </p>
      <table className="saisie">
        <thead><tr><th>Mois</th><th>Situation</th><th className="droite">Reste dû</th><th>Montant versé</th></tr></thead>
        <tbody>
          {cases.map((c) => (
            <tr key={c.mois}>
              <td>
                <label className="case">
                  <input
                    type="checkbox"
                    checked={c.mois in choix}
                    disabled={!c.reste}
                    onChange={(e) => setChoix((x) => {
                      const suite = { ...x };
                      if (e.target.checked) suite[c.mois] = c.reste;
                      else delete suite[c.mois];
                      return suite;
                    })}
                  />
                  {libelleMois(c.mois)}
                </label>
              </td>
              <td><span className={`etat ${c.etat}`}>{ETATS[c.etat]}</span></td>
              <td className="droite">{argent(c.reste, params.monnaie)}</td>
              <td>
                {c.mois in choix && (
                  <input type="number" min="1" max={c.reste} required aria-label={`Montant ${libelleMois(c.mois)}`} value={choix[c.mois]} onChange={(e) => setChoix((x) => ({ ...x, [c.mois]: e.target.value }))} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grille">
        <Champ label="Date du paiement"><input type="date" value={jour} onChange={(e) => setJour(e.target.value)} /></Champ>
        <Champ label="Mode de paiement"><Choix value={mode} onChange={(e) => setMode(e.target.value)} options={MODES_PAIEMENT} /></Champ>
        <Champ label="Note"><input value={note} onChange={(e) => setNote(e.target.value)} /></Champ>
      </div>
      {siens.length > 0 && (
        <>
          <h3>Paiements enregistrés</h3>
          <table className="saisie">
            <tbody>
              {siens.map((p) => (
                <tr key={p.id}>
                  <td>{dateCourte(p.date_paiement)}</td>
                  <td>{p.recu}</td>
                  <td>{libelleMois(p.mois)}</td>
                  <td className="droite">{argent(p.montant, params.monnaie)}</td>
                  <td className="droite">
                    <BoutonIcone icone={Printer} libelle="Reçu en PDF" onClick={() => imprimer(p.recu)} />
                    <BoutonIcone icone={Trash2} libelle="Annuler ce paiement" variante="danger" onClick={() => annuler(p)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Formulaire>
  );
}

function Journal() {
  const { params, agir, exporter } = useApp();
  const [du, setDu] = useState('');
  const [au, setAu] = useState('');
  const [recherche, setRecherche] = useState('');
  const { data } = useDonnees('ecolage.journal', { du, au });
  if (!data) return null;
  const lignes = data.filter((p) => contient(recherche, p.nom, p.prenom, p.recu, p.classe ?? ''));
  const total = lignes.reduce((s, p) => s + p.montant, 0);
  const intitule = du || au ? `Du ${dateCourte(du) || 'début'} au ${dateCourte(au) || 'ce jour'}` : `Année scolaire ${params.annee_scolaire}`;
  return (
    <>
      <div className="filtres">
        <Recherche value={recherche} onChange={setRecherche} placeholder="Élève, classe ou n° de reçu" />
        <label className="en-ligne">Du <input type="date" value={du} onChange={(e) => setDu(e.target.value)} /></label>
        <label className="en-ligne">au <input type="date" value={au} onChange={(e) => setAu(e.target.value)} /></label>
        <strong className="pousse">Total : {argent(total, params.monnaie)}</strong>
        <BoutonPdf disabled={!lignes.length} onClick={() => exporter(journal(params, lignes, intitule))}>Journal en PDF</BoutonPdf>
      </div>
      <Tableau
        lignes={lignes}
        vide={<Vide titre="Aucun paiement sur cette période" />}
        colonnes={[
          { titre: 'Date', rendu: (p) => dateCourte(p.date_paiement) },
          { titre: 'Reçu', rendu: (p) => p.recu },
          { titre: 'Élève', rendu: (p) => nomComplet(p) },
          { titre: 'Classe', rendu: (p) => p.classe },
          { titre: 'Objet', rendu: (p) => libelleMois(p.mois) },
          { titre: 'Mode', rendu: (p) => p.mode },
          { titre: 'Montant', classe: 'droite', rendu: (p) => argent(p.montant, params.monnaie) },
          {
            titre: 'Reçu PDF',
            classe: 'droite',
            rendu: (p) => <BoutonIcone icone={Printer} libelle="Reçu en PDF" onClick={() => agir(async () => exporter(recu(params, await api('ecolage.recu', { recu: p.recu }))))} />,
          },
        ]}
      />
    </>
  );
}

export default function Ecolage({ options }) {
  const { params, exporter } = useApp();
  const { data, recharger, erreur } = useDonnees('ecolage.registre');
  const { data: classes } = useDonnees('classes.lister');
  const [onglet, setOnglet] = useState('registre');
  const [classe, setClasse] = useState('');
  const [recherche, setRecherche] = useState('');
  const [selection, setSelection] = useState(null);
  const ouvertDirect = useRef(false);

  useEffect(() => {
    if (options.eleve && data && !ouvertDirect.current) {
      ouvertDirect.current = true;
      if (data.lignes.some((l) => l.id === options.eleve)) setSelection({ id: options.eleve });
    }
  }, [data, options.eleve]);

  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!data || !classes) return null;

  const lignes = data.lignes.filter((l) => (!classe || String(l.classe_id) === classe)
    && contient(recherche, l.nom, l.prenom, l.matricule));
  const retards = lignes.filter((l) => l.arriere > 0).sort((a, b) => b.arriere - a.arriere);
  const intitule = classes.find((c) => String(c.id) === classe)?.nom ?? 'Toutes les classes';
  const eleve = selection && data.lignes.find((l) => l.id === selection.id);
  const totalPaye = lignes.reduce((s, l) => s + l.total_paye, 0);
  const totalRetard = lignes.reduce((s, l) => s + l.arriere, 0);

  const vide = <Vide titre="Aucun élève à afficher"><p>L’écolage concerne les élèves inscrits dans une classe.</p></Vide>;

  const filtres = (
    <>
      <Recherche value={recherche} onChange={setRecherche} placeholder="Nom ou matricule" />
      <Choix aria-label="Classe" value={classe} onChange={(e) => setClasse(e.target.value)} vide="Toutes les classes" options={classes.map((c) => [c.id, c.nom])} />
    </>
  );

  return (
    <>
      <EnTete titre="Écolage" resume={`${argent(totalPaye, params.monnaie)} encaissés, ${argent(totalRetard, params.monnaie)} en retard (${intitule.toLowerCase()})`} />
      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        options={[['registre', 'Registre mensuel'], ['impayes', `Impayés (${retards.length})`], ['journal', 'Journal des reçus']]}
      />

      {onglet === 'registre' && (
        <>
          <div className="filtres">
            {filtres}
            <span className="legende pousse">
              {['paye', 'partiel', 'impaye', 'a_venir'].map((e) => <span key={e} className={`etat ${e}`}>{ETATS[e]}</span>)}
            </span>
            <BoutonPdf disabled={!lignes.length} onClick={() => exporter(registreEcolage(params, data.mois, lignes, intitule))}>Registre en PDF</BoutonPdf>
          </div>
          <Tableau
            lignes={lignes}
            parPage={25}
            vide={vide}
            colonnes={[
              {
                titre: 'Élève',
                classe: 'colonne-fixe',
                rendu: (l) => <button type="button" className="nom-eleve" onClick={() => setSelection({ id: l.id })}><strong>{l.nom}</strong> {l.prenom}<small>{l.classe}</small></button>,
              },
              ...['inscription', ...data.mois].map((m, i) => ({
                titre: i ? moisCourt(m) : 'Inscr.',
                classe: `case-mois${m === data.mois_courant ? ' courant' : ''}`,
                rendu: (l) => {
                  const c = i ? l.cases[i - 1] : l.inscription;
                  const detail = `${libelleMois(m)} : ${ETATS[c.etat]}, ${argent(c.paye, params.monnaie)} sur ${argent(c.du, params.monnaie)}`;
                  return (
                    <button type="button" className={`etat ${c.etat}`} title={detail} aria-label={`${nomComplet(l)}, ${detail}`} onClick={() => setSelection({ id: l.id, mois: m })}>
                      {c.etat === 'paye' ? '✓' : c.etat === 'partiel' ? '½' : c.etat === 'impaye' ? '!' : c.etat === 'exempt' ? '—' : ''}
                    </button>
                  );
                },
              })),
              { titre: 'Arriéré', classe: 'droite', rendu: (l) => (l.arriere ? <span className="rouge">{nombre(l.arriere)}</span> : '') },
            ]}
          />
        </>
      )}

      {onglet === 'impayes' && (
        <>
          <div className="filtres">
            {filtres}
            <strong className="pousse">Total dû : {argent(totalRetard, params.monnaie)}</strong>
            <BoutonPdf disabled={!retards.length} onClick={() => exporter(impayes(params, retards, intitule))}>Liste des impayés en PDF</BoutonPdf>
          </div>
          <Tableau
            lignes={retards}
            onLigne={(l) => setSelection({ id: l.id })}
            vide={<Vide titre="Aucun impayé"><p>Tous les mois échus sont réglés.</p></Vide>}
            colonnes={[
              { titre: 'Élève', rendu: (l) => <><strong>{l.nom}</strong> {l.prenom}</> },
              { titre: 'Classe', rendu: (l) => l.classe },
              {
                titre: 'Mois non soldés',
                rendu: (l) => [l.inscription, ...l.cases].filter((c) => c.echu && c.reste > 0)
                  .map((c) => (c.mois === 'inscription' ? 'Inscription' : moisCourt(c.mois))).join(', '),
              },
              { titre: 'Tuteur', rendu: (l) => l.tuteur },
              { titre: 'Téléphone', rendu: (l) => l.telephone_tuteur },
              { titre: 'Reste dû', classe: 'droite', rendu: (l) => <strong className="rouge">{argent(l.arriere, params.monnaie)}</strong> },
            ]}
          />
        </>
      )}

      {onglet === 'journal' && <Journal />}

      {eleve && <Encaissement key={eleve.id} eleve={eleve} moisChoisi={selection.mois} onFermer={() => setSelection(null)} onChange={recharger} />}
    </>
  );
}
