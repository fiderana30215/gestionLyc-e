import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonPdf, Tableau, Recherche, Choix, Champ, Formulaire, Onglets, ActionsLigne, Vide, useSaisie,
} from '../components/ui.jsx';
import { MOIS, TYPES_EVENEMENT, PUBLICS, aujourdHui, libelleMois } from '../../electron/shared/constants.js';
import { moisDeLAgenda, joursDuMois, evenementsDuJour } from '../lib/calendrier.js';
import { contient, periode, dateLongue } from '../lib/format.js';
import { calendrierAnnuel, listeEvenements } from '../pdf/planning.js';

const typesOptions = Object.entries(TYPES_EVENEMENT).map(([k, t]) => [k, t.libelle]);

function FormEvenement({ evenement, onFermer, onEnregistre }) {
  const { valeurs, lier, setValeurs } = useSaisie({ type: 'autre', public: 'Tous', ...evenement });
  return (
    <Formulaire
      titre={evenement.id ? 'Modifier l’événement' : 'Nouvel événement'}
      onFermer={onFermer}
      onValider={async () => { await api('agenda.enregistrer', valeurs); await onEnregistre(); }}
    >
      <div className="grille">
        <Champ label="Titre *" large><input {...lier('titre')} required autoFocus /></Champ>
        <Champ label="Type"><Choix {...lier('type')} options={typesOptions} /></Champ>
        <Champ label="Public concerné"><Choix {...lier('public')} options={PUBLICS} /></Champ>
        <Champ label="Du *">
          <input
            type="date"
            required
            value={valeurs.date_debut ?? ''}
            onChange={(e) => setValeurs((v) => ({
              ...v,
              date_debut: e.target.value,
              date_fin: !v.date_fin || v.date_fin < e.target.value ? e.target.value : v.date_fin,
            }))}
          />
        </Champ>
        <Champ label="Au"><input type="date" min={valeurs.date_debut} {...lier('date_fin')} /></Champ>
        <Champ label="Lieu" large><input {...lier('lieu')} /></Champ>
        <Champ label="Description" large><textarea rows="3" {...lier('description')} /></Champ>
      </div>
    </Formulaire>
  );
}

export default function Agenda({ options }) {
  const { params, agir, confirmer, exporter } = useApp();
  const { data, recharger, erreur } = useDonnees('agenda.lister');
  const mois = moisDeLAgenda(params);
  const jourActuel = aujourdHui();
  const [onglet, setOnglet] = useState('annee');
  const [jour, setJour] = useState(() => {
    if (options.mois) return `${options.mois}-01`;
    return jourActuel;
  });
  const [moisEntier, setMoisEntier] = useState(Boolean(options.mois));
  const [type, setType] = useState('');
  const [recherche, setRecherche] = useState('');
  const [edition, setEdition] = useState(null);
  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!data) return null;

  const evenements = data.filter((e) => !type || e.type === type);
  const filtres = evenements.filter((e) => contient(recherche, e.titre, e.description ?? '', e.lieu ?? ''));
  const cleMois = jour.slice(0, 7);
  const panneau = moisEntier
    ? evenements.filter((e) => e.date_debut.slice(0, 7) <= cleMois && e.date_fin.slice(0, 7) >= cleMois)
    : evenementsDuJour(evenements, jour);

  async function supprimer(e) {
    if (await confirmer({ titre: `Supprimer « ${e.titre} » ?`, message: 'L’événement sera retiré de l’agenda.', libelle: 'Supprimer', danger: true })) {
      await agir(async () => { await api('agenda.supprimer', { id: e.id }); await recharger(); }, 'Événement supprimé');
    }
  }

  return (
    <>
      <EnTete titre="Agenda de l’année" resume={`Année scolaire ${params.annee_scolaire}, ${data.length} événement(s)`}>
        <BoutonPdf onClick={() => exporter(calendrierAnnuel(params, evenements))}>Calendrier annuel</BoutonPdf>
        <BoutonPdf disabled={!filtres.length} onClick={() => exporter(listeEvenements(params, filtres, type ? TYPES_EVENEMENT[type].libelle : 'Tous les événements'))}>Liste en PDF</BoutonPdf>
        <Bouton variante="primaire" icone={Plus} onClick={() => setEdition(moisEntier ? {} : { date_debut: jour, date_fin: jour })}>Nouvel événement</Bouton>
      </EnTete>
      <div className="filtres">
        <Onglets valeur={onglet} onChange={setOnglet} options={[['annee', 'Vue de l’année'], ['liste', 'Liste']]} />
        <Choix aria-label="Type d’événement" value={type} onChange={(e) => setType(e.target.value)} vide="Tous les types" options={typesOptions} />
        {onglet === 'liste' && <Recherche value={recherche} onChange={setRecherche} />}
      </div>

      {onglet === 'annee' ? (
        <div className="agenda">
          <div>
            <div className="annee">
              {mois.map((m) => (
                <section key={m} className="mois">
                  <button type="button" className="titre-mois" onClick={() => { setJour(`${m}-01`); setMoisEntier(true); }}>
                    {MOIS[Number(m.slice(5)) - 1]} {m.slice(0, 4)}
                  </button>
                  <div className="jours">
                    {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, i) => <b key={i}>{l}</b>)}
                    {joursDuMois(m).map((d, i) => {
                      if (!d) return <span key={i} />;
                      const liste = evenementsDuJour(evenements, d);
                      const choisi = !moisEntier && d === jour;
                      return (
                        <button
                          key={d}
                          type="button"
                          className={[liste.length && 'plein', d === jourActuel && 'aujourdhui', choisi && 'choisi', i % 7 > 4 && 'weekend'].filter(Boolean).join(' ')}
                          style={liste.length ? { '--couleur': TYPES_EVENEMENT[liste[0].type].couleur } : undefined}
                          title={liste.map((e) => e.titre).join('\n') || undefined}
                          aria-label={`${dateLongue(d)}${liste.length ? `, ${liste.length} événement(s)` : ''}`}
                          onClick={() => { setJour(d); setMoisEntier(false); }}
                          onDoubleClick={() => setEdition({ date_debut: d, date_fin: d })}
                        >
                          {Number(d.slice(8))}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
            <div className="legende-agenda">
              {Object.values(TYPES_EVENEMENT).map((t) => <span key={t.libelle} className="pastille" style={{ '--couleur': t.couleur }}>{t.libelle}</span>)}
            </div>
          </div>
          <aside className="panneau">
            <h2>{moisEntier ? libelleMois(cleMois) : dateLongue(jour, { jour: true })}</h2>
            {panneau.length ? (
              <ul className="liste-evenements">
                {panneau.map((e) => (
                  <li key={e.id} style={{ '--couleur': TYPES_EVENEMENT[e.type].couleur }}>
                    <strong>{e.titre}</strong>
                    <span>{periode(e.date_debut, e.date_fin)}</span>
                    <span>{[TYPES_EVENEMENT[e.type].libelle, e.lieu, e.public !== 'Tous' && e.public].filter(Boolean).join(', ')}</span>
                    {e.description && <p>{e.description}</p>}
                    <ActionsLigne onModifier={() => setEdition(e)} onSupprimer={() => supprimer(e)} />
                  </li>
                ))}
              </ul>
            ) : <Vide titre="Aucun événement" />}
            <Bouton icone={Plus} onClick={() => setEdition(moisEntier ? { date_debut: `${cleMois}-01`, date_fin: `${cleMois}-01` } : { date_debut: jour, date_fin: jour })}>
              Ajouter ici
            </Bouton>
          </aside>
        </div>
      ) : (
        <Tableau
          lignes={filtres}
          onLigne={setEdition}
          vide={<Vide titre="Aucun événement" />}
          colonnes={[
            { titre: 'Dates', rendu: (e) => periode(e.date_debut, e.date_fin) },
            { titre: 'Événement', rendu: (e) => <strong>{e.titre}</strong> },
            { titre: 'Type', rendu: (e) => <span className="pastille" style={{ '--couleur': TYPES_EVENEMENT[e.type].couleur }}>{TYPES_EVENEMENT[e.type].libelle}</span> },
            { titre: 'Public', rendu: (e) => e.public },
            { titre: 'Lieu', rendu: (e) => e.lieu },
            { titre: 'Actions', classe: 'droite', rendu: (e) => <ActionsLigne onModifier={() => setEdition(e)} onSupprimer={() => supprimer(e)} /> },
          ]}
        />
      )}

      {edition && <FormEvenement evenement={edition} onFermer={() => setEdition(null)} onEnregistre={async () => { await recharger(); setEdition(null); }} />}
    </>
  );
}
