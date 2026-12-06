import { useState } from 'react';
import { Plus, FileDown } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonPdf, BoutonIcone, Tableau, Recherche, Choix, Champ, Formulaire, Modale, Onglets,
  ActionsLigne, Etiquette, Vide, useSaisie,
} from '../components/ui.jsx';
import GrilleSemaine from '../components/GrilleSemaine.jsx';
import { MODES_PAIEMENT, JOURS, libelleMois } from '../../electron/shared/constants.js';
import { contient, nomComplet, argent, dateCourte } from '../lib/format.js';
import { listeProfesseurs, ficheProfesseur } from '../pdf/scolarite.js';

function FormProfesseur({ prof, matieres, onFermer, onEnregistre }) {
  const { params } = useApp();
  const { valeurs, lier, changer } = useSaisie({
    sexe: 'M', type_contrat: 'permanent', statut: 'actif', mode_paiement: 'Espèces', heures_max: 24,
    ...prof,
    matiere_ids: prof.matieres?.map((m) => m.id) ?? [],
    indisponibilites: prof.indisponibilites ?? [],
  });
  const basculer = (champ, element) => changer(champ, valeurs[champ].includes(element)
    ? valeurs[champ].filter((x) => x !== element)
    : [...valeurs[champ], element]);

  return (
    <Formulaire
      large
      titre={prof.id ? 'Modifier le professeur' : 'Nouveau professeur'}
      onFermer={onFermer}
      onValider={async () => {
        await api('professeurs.enregistrer', valeurs);
        await onEnregistre();
      }}
    >
      <fieldset>
        <legend>Identité</legend>
        <div className="grille">
          <Champ label="Nom *"><input {...lier('nom')} required autoFocus /></Champ>
          <Champ label="Prénom"><input {...lier('prenom')} /></Champ>
          <Champ label="Sexe"><Choix {...lier('sexe')} options={[['M', 'Masculin'], ['F', 'Féminin']]} /></Champ>
          <Champ label="Date de naissance"><input type="date" {...lier('date_naissance')} /></Champ>
          <Champ label="N° CIN"><input {...lier('cin')} /></Champ>
          <Champ label="Matricule" aide="Laissez vide pour une numérotation automatique."><input {...lier('matricule')} /></Champ>
          <Champ label="Téléphone"><input type="tel" {...lier('telephone')} /></Champ>
          <Champ label="E-mail"><input type="email" {...lier('email')} /></Champ>
          <Champ label="Adresse"><input {...lier('adresse')} /></Champ>
        </div>
      </fieldset>
      <fieldset>
        <legend>Matières enseignées</legend>
        {matieres.length ? (
          <div className="cases">
            {matieres.map((m) => (
              <label key={m.id}>
                <input type="checkbox" checked={valeurs.matiere_ids.includes(m.id)} onChange={() => basculer('matiere_ids', m.id)} />
                {m.nom}
              </label>
            ))}
          </div>
        ) : <p className="aide">Créez d’abord les matières dans « Classes et matières ».</p>}
      </fieldset>
      <fieldset>
        <legend>Contrat et paiement</legend>
        <div className="grille">
          <Champ label="Contrat"><Choix {...lier('type_contrat')} options={[['permanent', 'Permanent (salaire mensuel)'], ['vacataire', 'Vacataire (payé à l’heure)']]} /></Champ>
          {valeurs.type_contrat === 'permanent'
            ? <Champ label={`Salaire mensuel (${params.monnaie})`}><input type="number" min="0" {...lier('salaire_base')} /></Champ>
            : <Champ label={`Taux horaire (${params.monnaie})`}><input type="number" min="0" {...lier('taux_horaire')} /></Champ>}
          <Champ label="Heures maximum par semaine"><input type="number" min="1" max="60" {...lier('heures_max')} /></Champ>
          <Champ label="Date d’embauche"><input type="date" {...lier('date_embauche')} /></Champ>
          <Champ label="Mode de paiement"><Choix {...lier('mode_paiement')} options={MODES_PAIEMENT} /></Champ>
          <Champ label="N° de compte ou de téléphone"><input {...lier('compte')} /></Champ>
          <Champ label="Statut" aide="Un professeur inactif n’est ni planifié ni payé."><Choix {...lier('statut')} options={[['actif', 'Actif'], ['inactif', 'Inactif']]} /></Champ>
        </div>
      </fieldset>
      <fieldset>
        <legend>Disponibilités</legend>
        <p className="aide">Cliquez sur les heures où le professeur ne peut pas enseigner.</p>
        <GrilleSemaine
          params={params}
          classe="disponibilites"
          cellule={(jour, creneau, ferme) => {
            const cle = `${jour}-${creneau}`;
            const absent = valeurs.indisponibilites.includes(cle);
            return (
              <td className={ferme ? 'ferme' : ''}>
                {!ferme && (
                  <button
                    type="button"
                    className={absent ? 'absent' : ''}
                    aria-pressed={absent}
                    aria-label={`${JOURS[jour]} ${params.creneaux[creneau].debut}`}
                    onClick={() => basculer('indisponibilites', cle)}
                  >
                    {absent ? 'Absent' : 'Libre'}
                  </button>
                )}
              </td>
            );
          }}
        />
      </fieldset>
    </Formulaire>
  );
}

function FicheProfesseur({ prof, onFermer, onModifier }) {
  const { params, exporter } = useApp();
  const { data, erreur } = useDonnees('professeurs.details', { id: prof.id });
  const [onglet, setOnglet] = useState('identite');
  const indisponibilites = new Set(prof.indisponibilites);
  const details = [
    ['Matricule', prof.matricule],
    ['Sexe', prof.sexe === 'F' ? 'Féminin' : 'Masculin'],
    ['Date de naissance', dateCourte(prof.date_naissance)],
    ['N° CIN', prof.cin],
    ['Téléphone', prof.telephone],
    ['E-mail', prof.email],
    ['Adresse', prof.adresse],
  ];

  return (
    <Modale
      large
      titre={nomComplet(prof)}
      onFermer={onFermer}
      pied={(
        <>
          <BoutonPdf onClick={() => exporter(ficheProfesseur(params, prof))}>Fiche en PDF</BoutonPdf>
          <Bouton variante="primaire" onClick={onModifier}>Modifier le profil</Bouton>
        </>
      )}
    >
      <Onglets
        valeur={onglet}
        onChange={setOnglet}
        options={[
          ['identite', 'Identité'],
          ['affectations', 'Classes et matières'],
          ['contrat', 'Contrat et paiement'],
          ['historique', 'Historique'],
          ['disponibilite', 'Disponibilité'],
        ]}
      />

      {onglet === 'identite' && (
        <div className="fiche">
          <dl>
            {details.filter(([, valeur]) => valeur).map(([label, valeur]) => (
              <div key={label}><dt>{label}</dt><dd>{valeur}</dd></div>
            ))}
            <div><dt>Statut</dt><dd><Etiquette ton={prof.statut === 'actif' ? 'vert' : 'neutre'}>{prof.statut === 'actif' ? 'Actif' : 'Inactif'}</Etiquette></dd></div>
          </dl>
        </div>
      )}

      {onglet === 'affectations' && (
        <>
          <h3>Matières autorisées</h3>
          {prof.matieres.length
            ? <p>{prof.matieres.map((m) => m.nom).join(', ')}</p>
            : <Vide titre="Aucune matière attribuée"><p>Modifiez le profil pour lui attribuer des matières.</p></Vide>}
          <h3>Classes et cours au programme</h3>
          {erreur ? <p className="erreur">{erreur}</p> : !data ? null : (
            <Tableau
              lignes={data.classes}
              vide={<Vide titre="Aucune classe attribuée"><p>Attribuez ce professeur dans le programme des classes.</p></Vide>}
              colonnes={[
                { titre: 'Classe', rendu: (ligne) => ligne.classe },
                { titre: 'Matière', rendu: (ligne) => ligne.matiere },
                { titre: 'Heures au programme', classe: 'centre', rendu: (ligne) => `${ligne.heures} h / sem.` },
                { titre: 'Heures planifiées', classe: 'centre', rendu: (ligne) => `${ligne.heures_planifiees} h / sem.` },
              ]}
            />
          )}
        </>
      )}

      {onglet === 'contrat' && (
        <dl className="fiche-details">
          <div><dt>Type de contrat</dt><dd>{prof.type_contrat === 'permanent' ? 'Permanent' : 'Vacataire'}</dd></div>
          <div><dt>Rémunération</dt><dd>{prof.type_contrat === 'permanent'
            ? `${argent(prof.salaire_base, params.monnaie)} / mois`
            : `${argent(prof.taux_horaire, params.monnaie)} / heure`}</dd></div>
          <div><dt>Heures maximum par semaine</dt><dd>{prof.heures_max}</dd></div>
          <div><dt>Date d’embauche</dt><dd>{dateCourte(prof.date_embauche) || '—'}</dd></div>
          <div><dt>Mode de paiement</dt><dd>{prof.mode_paiement}</dd></div>
          <div><dt>Compte ou téléphone</dt><dd>{prof.compte || '—'}</dd></div>
        </dl>
      )}

      {onglet === 'historique' && (
        erreur ? <p className="erreur">{erreur}</p> : !data ? null : (
          <Tableau
            lignes={data.historique}
            cle={(ligne) => ligne.mois}
            vide={<Vide titre="Aucun historique de paie"><p>Les fiches apparaîtront ici après la génération de la paie.</p></Vide>}
            colonnes={[
              { titre: 'Période', rendu: (ligne) => libelleMois(ligne.mois) },
              { titre: 'Contrat', rendu: (ligne) => ligne.type_contrat === 'permanent' ? 'Permanent' : `Vacataire (${ligne.heures} h)` },
              { titre: 'Base', classe: 'droite', rendu: (ligne) => argent(ligne.base, params.monnaie) },
              { titre: 'Primes', classe: 'droite', rendu: (ligne) => argent(ligne.primes, params.monnaie) },
              { titre: 'Retenues', classe: 'droite', rendu: (ligne) => argent(ligne.cotisations + ligne.retenues, params.monnaie) },
              { titre: 'Net', classe: 'droite', rendu: (ligne) => <strong>{argent(ligne.net, params.monnaie)}</strong> },
              { titre: 'Paiement', rendu: (ligne) => ligne.statut === 'paye'
                ? <Etiquette ton="vert">Payé le {dateCourte(ligne.date_paiement)}</Etiquette>
                : <Etiquette ton="jaune">En attente</Etiquette> },
            ]}
          />
        )
      )}

      {onglet === 'disponibilite' && (
        <>
          <p className="aide">Créneaux marqués « Indisponible » ne sont pas proposés lors de la génération de l’emploi du temps.</p>
          <GrilleSemaine
            params={params}
            classe="disponibilites"
            cellule={(jour, creneau, ferme) => {
              const absent = indisponibilites.has(`${jour}-${creneau}`);
              return (
                <td className={ferme ? 'ferme' : ''}>
                  {!ferme && <span className={absent ? 'absent' : 'disponible'}>{absent ? 'Indisponible' : 'Disponible'}</span>}
                </td>
              );
            }}
          />
        </>
      )}
    </Modale>
  );
}

export default function Professeurs() {
  const { params, agir, confirmer, exporter } = useApp();
  const { data: profs, recharger, erreur } = useDonnees('professeurs.lister');
  const { data: matieres } = useDonnees('matieres.lister');
  const [recherche, setRecherche] = useState('');
  const [matiere, setMatiere] = useState('');
  const [contrat, setContrat] = useState('');
  const [edition, setEdition] = useState(null);
  const [fiche, setFiche] = useState(null);
  const [retourFiche, setRetourFiche] = useState(false);
  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!profs || !matieres) return null;

  const filtres = profs.filter((p) => (!contrat || p.type_contrat === contrat)
    && (!matiere || p.matieres.some((m) => String(m.id) === matiere))
    && contient(recherche, p.nom, p.prenom, p.matricule, p.telephone));

  async function supprimer(p) {
    const ok = await confirmer({
      titre: `Supprimer ${nomComplet(p)} ?`,
      message: 'Ses fiches de paie seront effacées et ses cours resteront sans professeur. Pour garder l’historique, passez-le plutôt en « Inactif ».',
      libelle: 'Supprimer',
      danger: true,
    });
    if (ok) await agir(async () => { await api('professeurs.supprimer', { id: p.id }); await recharger(); }, 'Professeur supprimé');
  }

  return (
    <>
      <EnTete titre="Professeurs" resume={`${profs.filter((p) => p.statut === 'actif').length} en activité`}>
        <BoutonPdf disabled={!filtres.length} onClick={() => exporter(listeProfesseurs(params, filtres))}>Liste en PDF</BoutonPdf>
        <Bouton variante="primaire" icone={Plus} onClick={() => setEdition({})}>Nouveau professeur</Bouton>
      </EnTete>
      <div className="filtres">
        <Recherche value={recherche} onChange={setRecherche} placeholder="Nom, matricule ou téléphone" />
        <Choix aria-label="Matière" value={matiere} onChange={(e) => setMatiere(e.target.value)} vide="Toutes les matières" options={matieres.map((m) => [m.id, m.nom])} />
        <Choix aria-label="Contrat" value={contrat} onChange={(e) => setContrat(e.target.value)} vide="Tous les contrats" options={[['permanent', 'Permanents'], ['vacataire', 'Vacataires']]} />
      </div>
      <Tableau
        lignes={filtres}
        onLigne={setFiche}
        vide={<Vide titre={profs.length ? 'Aucun professeur ne correspond' : 'Aucun professeur enregistré'} />}
        colonnes={[
          { titre: 'Matricule', rendu: (p) => p.matricule },
          { titre: 'Nom et prénom', rendu: (p) => <><strong>{p.nom}</strong> {p.prenom}{p.statut !== 'actif' && <> <Etiquette>Inactif</Etiquette></>}</> },
          { titre: 'Matières', rendu: (p) => p.matieres.map((m) => m.nom).join(', ') || <Etiquette ton="jaune">Aucune</Etiquette> },
          { titre: 'Contrat', rendu: (p) => (p.type_contrat === 'permanent' ? 'Permanent' : 'Vacataire') },
          { titre: 'Heures', rendu: (p) => <span className={p.heures_hebdo > p.heures_max ? 'rouge' : ''}>{p.heures_hebdo} / {p.heures_max}</span>, classe: 'centre' },
          { titre: 'Rémunération', classe: 'droite', rendu: (p) => (p.type_contrat === 'permanent' ? argent(p.salaire_base, params.monnaie) : `${argent(p.taux_horaire, params.monnaie)} / h`) },
          { titre: 'Téléphone', rendu: (p) => p.telephone },
          {
            titre: 'Actions',
            classe: 'droite',
            rendu: (p) => (
              <ActionsLigne onModifier={() => setEdition(p)} onSupprimer={() => supprimer(p)}>
                <BoutonIcone icone={FileDown} libelle="Fiche en PDF" onClick={() => exporter(ficheProfesseur(params, p))} />
              </ActionsLigne>
            ),
          },
        ]}
      />
      {fiche && !edition && (
        <FicheProfesseur
          prof={fiche}
          onFermer={() => setFiche(null)}
          onModifier={() => { setEdition(fiche); setRetourFiche(true); setFiche(null); }}
        />
      )}
      {edition && (
        <FormProfesseur
          prof={edition}
          matieres={matieres}
          onFermer={() => { setEdition(null); setRetourFiche(false); }}
          onEnregistre={async () => {
            await recharger();
            if (retourFiche) {
              const actualises = await api('professeurs.lister');
              setFiche(actualises.find((p) => p.id === edition.id) ?? null);
            }
            setEdition(null);
            setRetourFiche(false);
          }}
        />
      )}
    </>
  );
}
