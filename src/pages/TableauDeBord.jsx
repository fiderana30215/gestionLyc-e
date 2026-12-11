import { useState } from 'react';
import { AlertTriangle, Building2, GraduationCap, Presentation, School, Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import { EnTete, Bouton, Etiquette, Vide } from '../components/ui.jsx';
import { TYPES_EVENEMENT, libelleMois, moisCourt, aujourdHui } from '../../electron/shared/constants.js';
import { argent, nombre, dateLongue, periode } from '../lib/format.js';

/** Frise de l'année scolaire : un mois par colonne, les événements en traits de couleur. */
function Frise({ params, evenements, onOuvrir }) {
  const debut = Number(params.annee_scolaire.slice(0, 4));
  const courant = aujourdHui().slice(0, 7);
  const mois = Array.from({ length: 12 }, (_, i) => {
    const index = params.mois_debut - 1 + i;
    return `${debut + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
  });
  return (
    <section className="frise" aria-label="Année scolaire">
      {mois.map((m) => {
        const duMois = evenements.filter((e) => e.date_debut.slice(0, 7) <= m && e.date_fin.slice(0, 7) >= m);
        return (
          <button
            key={m}
            type="button"
            className={m === courant ? 'courant' : m < courant ? 'passe' : ''}
            onClick={() => onOuvrir(m)}
            title={duMois.map((e) => e.titre).join('\n') || 'Aucun événement'}
          >
            <span>{moisCourt(m)}</span>
            <span className="marques">
              {duMois.slice(0, 4).map((e) => (
                <i key={e.id} style={{ background: TYPES_EVENEMENT[e.type]?.couleur }} />
              ))}
            </span>
          </button>
        );
      })}
    </section>
  );
}

export default function TableauDeBord() {
  const { params, agir, allerA, rechargerParams } = useApp();
  const { data, erreur, recharger } = useDonnees('tableau.lire');
  const [chargement, setChargement] = useState(false);
  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!data) return null;

  const vide = !data.classes && !data.eleves.total && !data.professeurs;
  const courant = data.reference.slice(0, 7);
  const moisActuel = data.ecolage.mois.find((m) => m.mois === courant);
  const maximum = Math.max(...data.ecolage.mois.map((m) => m.attendu), 1);

  async function demo() {
    setChargement(true);
    await agir(async () => {
      await api('demo.charger');
      await rechargerParams();
      await recharger();
    }, 'Données de démonstration chargées');
    setChargement(false);
  }

  return (
    <>
      <EnTete
        titre={params.proviseur ? `Bonjour, ${params.proviseur}` : 'Bonjour'}
        resume={dateLongue(data.reference, { jour: true })}
      />

      {vide && (
        <section className="panneau accueil-vide">
          <h2>Préparez votre établissement</h2>
          <ol>
            <li>Renseignez le nom, le logo et les horaires dans les paramètres.</li>
            <li>Créez les matières puis les classes avec leur programme.</li>
            <li>Ajoutez les professeurs et les élèves.</li>
            <li>Générez l’emploi du temps.</li>
          </ol>
          <div className="actions">
            <Bouton variante="primaire" onClick={() => allerA('parametres')}>Ouvrir les paramètres</Bouton>
            <Bouton onClick={demo} disabled={chargement}>
              {chargement ? 'Chargement en cours…' : 'Essayer avec des données de démonstration'}
            </Bouton>
          </div>
        </section>
      )}

      <Frise params={params} evenements={data.annee} onOuvrir={(mois) => allerA('agenda', { mois })} />

      <section className="reperes">
        <button type="button" className="repere-eleves" onClick={() => allerA('eleves')}>
          <span className="repere-icone"><Users size={22} aria-hidden="true" /></span>
          <strong>{nombre(data.eleves.total)}</strong>
          <span>élèves inscrits, dont {data.eleves.filles} filles</span>
        </button>
        <button type="button" className="repere-college" onClick={() => allerA('eleves', { cycle: 'college' })}>
          <span className="repere-icone"><School size={22} aria-hidden="true" /></span>
          <strong>{nombre(data.eleves.college)}</strong>
          <span>au collège</span>
        </button>
        <button type="button" className="repere-lycee" onClick={() => allerA('eleves', { cycle: 'lycee' })}>
          <span className="repere-icone"><GraduationCap size={22} aria-hidden="true" /></span>
          <strong>{nombre(data.eleves.lycee)}</strong>
          <span>au lycée</span>
        </button>
        <button type="button" className="repere-professeurs" onClick={() => allerA('professeurs')}>
          <span className="repere-icone"><Presentation size={22} aria-hidden="true" /></span>
          <strong>{nombre(data.professeurs)}</strong>
          <span>professeurs en activité</span>
        </button>
        <button type="button" className="repere-classes" onClick={() => allerA('classes')}>
          <span className="repere-icone"><Building2 size={22} aria-hidden="true" /></span>
          <strong>{nombre(data.classes)}</strong>
          <span>classes</span>
        </button>
      </section>

      {(data.cours_non_places > 0 || data.eleves.sans_classe > 0) && (
        <div className="alertes">
          {data.cours_non_places > 0 && (
            <button type="button" onClick={() => allerA('edt')}>
              <AlertTriangle size={17} aria-hidden="true" />
              {data.cours_non_places} heure(s) du programme ne sont pas à l’emploi du temps
            </button>
          )}
          {data.eleves.sans_classe > 0 && (
            <button type="button" onClick={() => allerA('eleves', { classe: 'aucune' })}>
              <AlertTriangle size={17} aria-hidden="true" />
              {data.eleves.sans_classe} élève(s) sans classe
            </button>
          )}
        </div>
      )}

      <div className="deux-colonnes">
        <section className="panneau">
          <div className="panneau-titre">
            <h2>Écolage encaissé par mois</h2>
            <Bouton variante="lien" onClick={() => allerA('ecolage')}>Ouvrir le registre</Bouton>
          </div>
          <div className="histogramme">
            {data.ecolage.mois.map((m) => (
              <div key={m.mois} className={m.mois === courant ? 'courant' : ''} title={`${libelleMois(m.mois)} : ${argent(m.encaisse, params.monnaie)} sur ${argent(m.attendu, params.monnaie)}`}>
                <span className="barre" style={{ height: `${(m.attendu / maximum) * 100}%` }}>
                  <span style={{ height: `${m.attendu ? (m.encaisse / m.attendu) * 100 : 0}%` }} />
                </span>
                <small>{moisCourt(m.mois)}</small>
              </div>
            ))}
          </div>
          <dl className="bilan">
            {moisActuel && (
              <div>
                <dt>{libelleMois(courant)}</dt>
                <dd>{argent(moisActuel.encaisse, params.monnaie)} <small>sur {argent(moisActuel.attendu, params.monnaie)}</small></dd>
              </div>
            )}
            <div>
              <dt>Arriérés ({data.ecolage.en_retard} élèves)</dt>
              <dd className={data.ecolage.arriere ? 'rouge' : ''}>{argent(data.ecolage.arriere, params.monnaie)}</dd>
            </div>
            <div>
              <dt>Salaires du mois</dt>
              <dd>
                {data.paie.fiches
                  ? <>{argent(data.paie.paye, params.monnaie)} <small>payés sur {argent(data.paie.total, params.monnaie)}</small></>
                  : <Bouton variante="lien" onClick={() => allerA('salaires')}>Paie à générer</Bouton>}
              </dd>
            </div>
          </dl>
        </section>

        <div>
          <section className="panneau">
            <div className="panneau-titre">
              <h2>Prochains événements</h2>
              <Bouton variante="lien" onClick={() => allerA('agenda')}>Agenda</Bouton>
            </div>
            {data.evenements.length ? (
              <ul className="liste-evenements">
                {data.evenements.map((e) => (
                  <li key={e.id} style={{ '--couleur': TYPES_EVENEMENT[e.type]?.couleur }}>
                    <strong>{e.titre}</strong>
                    <span>{periode(e.date_debut, e.date_fin)}</span>
                  </li>
                ))}
              </ul>
            ) : <Vide titre="Rien à venir" />}
          </section>
          <section className="panneau">
            <div className="panneau-titre">
              <h2>Dernières publications</h2>
              <Bouton variante="lien" onClick={() => allerA('annonces')}>Tout voir</Bouton>
            </div>
            {data.publications.length ? (
              <ul className="liste-simple">
                {data.publications.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => allerA('annonces', { id: p.id })}>
                      <strong>{p.titre}</strong>
                      <span><Etiquette>{p.type}</Etiquette> {dateLongue(p.date_publication)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <Vide titre="Aucune publication" />}
          </section>
        </div>
      </div>
    </>
  );
}
