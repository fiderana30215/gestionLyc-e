import { useState } from 'react';
import { Plus, Pin, Pencil, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { useApp, useDonnees } from '../lib/contexte.jsx';
import {
  EnTete, Bouton, BoutonPdf, Recherche, Choix, Champ, Formulaire, Etiquette, Vide, useSaisie,
} from '../components/ui.jsx';
import { TYPES_PUBLICATION, PUBLICS, aujourdHui } from '../../electron/shared/constants.js';
import { contient, dateLongue } from '../lib/format.js';
import { publication, recueil } from '../pdf/planning.js';

function FormPublication({ element, onFermer, onEnregistre }) {
  const { params } = useApp();
  const { valeurs, lier, changer } = useSaisie({
    type: 'Annonce', public: 'Tous', date_publication: aujourdHui(), auteur: params.proviseur, ...element,
  });
  const case_ = (champ, texte) => (
    <label className="case">
      <input type="checkbox" checked={!!valeurs[champ]} onChange={(e) => changer(champ, e.target.checked ? 1 : 0)} />
      {texte}
    </label>
  );
  return (
    <Formulaire
      large
      titre={element.id ? 'Modifier la publication' : 'Nouvelle publication'}
      onFermer={onFermer}
      onValider={async () => {
        const id = await api('publications.enregistrer', valeurs);
        await onEnregistre(id);
      }}
    >
      <div className="grille">
        <Champ label="Type"><Choix {...lier('type')} options={TYPES_PUBLICATION} /></Champ>
        <Champ label="Destinataires"><Choix {...lier('public')} options={PUBLICS} /></Champ>
        <Champ label="Date"><input type="date" {...lier('date_publication')} /></Champ>
        <Champ label="Titre *" large><input {...lier('titre')} required autoFocus /></Champ>
        <Champ label="Texte *" large><textarea rows="11" {...lier('contenu')} required /></Champ>
        <Champ label="Signataire"><input {...lier('auteur')} /></Champ>
      </div>
      {case_('epingle', 'Épingler en haut de la liste')}
      {case_('important', 'Marquer comme important')}
    </Formulaire>
  );
}

export default function Annonces({ options }) {
  const { params, agir, confirmer, exporter } = useApp();
  const { data, recharger, erreur } = useDonnees('publications.lister');
  const [type, setType] = useState('');
  const [destinataires, setDestinataires] = useState('');
  const [recherche, setRecherche] = useState('');
  const [choisi, setChoisi] = useState(options.id ?? null);
  const [edition, setEdition] = useState(null);
  if (erreur) return <p className="erreur">{erreur}</p>;
  if (!data) return null;

  const liste = data.filter((p) => (!type || p.type === type)
    && (!destinataires || p.public === destinataires)
    && contient(recherche, p.titre, p.contenu));
  const courante = liste.find((p) => p.id === choisi) ?? liste[0];

  async function supprimer(p) {
    if (await confirmer({ titre: `Supprimer « ${p.titre} » ?`, message: 'Cette suppression est définitive.', libelle: 'Supprimer', danger: true })) {
      await agir(async () => { await api('publications.supprimer', { id: p.id }); await recharger(); }, 'Publication supprimée');
    }
  }

  return (
    <>
      <EnTete titre="Annonces et nouvelles" resume={`${liste.length} publication(s)`}>
        <BoutonPdf disabled={!liste.length} onClick={() => exporter(recueil(params, liste))}>Recueil en PDF</BoutonPdf>
        <Bouton variante="primaire" icone={Plus} onClick={() => setEdition({})}>Nouvelle publication</Bouton>
      </EnTete>
      <div className="filtres">
        <Recherche value={recherche} onChange={setRecherche} placeholder="Rechercher dans les titres et les textes" />
        <Choix aria-label="Type" value={type} onChange={(e) => setType(e.target.value)} vide="Tous les types" options={TYPES_PUBLICATION} />
        <Choix aria-label="Destinataires" value={destinataires} onChange={(e) => setDestinataires(e.target.value)} vide="Tous les destinataires" options={PUBLICS} />
      </div>
      {!courante ? (
        <Vide titre={data.length ? 'Aucune publication ne correspond' : 'Aucune publication'}>
          {!data.length && <p>Rédigez une annonce, une nouvelle ou une note de service, puis imprimez-la.</p>}
        </Vide>
      ) : (
        <div className="publications">
          <ul className="panneau sans-marge">
            {liste.map((p) => (
              <li key={p.id}>
                <button type="button" aria-current={p.id === courante.id} onClick={() => setChoisi(p.id)}>
                  <strong>{p.epingle ? <Pin size={14} aria-label="Épinglée" /> : null} {p.titre}</strong>
                  <span><Etiquette ton={p.important ? 'rouge' : 'neutre'}>{p.type}</Etiquette> {dateLongue(p.date_publication)}</span>
                </button>
              </li>
            ))}
          </ul>
          <article className="panneau feuille">
            <div className="actions">
              <Bouton icone={Pencil} onClick={() => setEdition(courante)}>Modifier</Bouton>
              <Bouton icone={Trash2} onClick={() => supprimer(courante)}>Supprimer</Bouton>
              <BoutonPdf variante="primaire" onClick={() => exporter(publication(params, courante))}>Imprimer en PDF</BoutonPdf>
            </div>
            <h2>{courante.titre}</h2>
            <p className="aide">
              {courante.type} du {dateLongue(courante.date_publication)}, destinataires : {courante.public.toLowerCase()}
              {courante.important ? <> <Etiquette ton="rouge">Important</Etiquette></> : null}
            </p>
            <div className="texte">{courante.contenu}</div>
            {courante.auteur && <p className="signataire">{courante.auteur}</p>}
          </article>
        </div>
      )}
      {edition && (
        <FormPublication
          element={edition}
          onFermer={() => setEdition(null)}
          onEnregistre={async (id) => { await recharger(); setChoisi(id); setEdition(null); }}
        />
      )}
    </>
  );
}
