import { useEffect, useRef, useState } from 'react';
import { X, Search, FileDown, Pencil, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';

export function EnTete({ titre, resume, children }) {
  return (
    <header className="entete">
      <div>
        <h1>{titre}</h1>
        {resume && <p>{resume}</p>}
      </div>
      <div className="actions">{children}</div>
    </header>
  );
}

export function Bouton({ icone: Icone, variante = '', children, ...props }) {
  return (
    <button type="button" className={`bouton ${variante}`} {...props}>
      {Icone && <Icone size={17} aria-hidden="true" />}
      {children}
    </button>
  );
}

export const BoutonPdf = ({ children = 'Exporter en PDF', ...props }) => (
  <Bouton icone={FileDown} {...props}>{children}</Bouton>
);

export function BoutonIcone({ icone: Icone, libelle, variante = '', ...props }) {
  return (
    <button type="button" className={`bouton-icone ${variante}`} title={libelle} aria-label={libelle} {...props}>
      <Icone size={17} aria-hidden="true" />
    </button>
  );
}

export const ActionsLigne = ({ onModifier, onSupprimer, children }) => (
  <div className="actions-ligne" onClick={(e) => e.stopPropagation()}>
    {children}
    {onModifier && <BoutonIcone icone={Pencil} libelle="Modifier" onClick={onModifier} />}
    {onSupprimer && <BoutonIcone icone={Trash2} libelle="Supprimer" variante="danger" onClick={onSupprimer} />}
  </div>
);

export function Modale({ titre, onFermer, large = false, children, pied }) {
  const ref = useRef(null);
  useEffect(() => {
    const element = ref.current;
    if (!element.open) {
      element.showModal();
      element.querySelector('.modale-corps input[required]:not([type="checkbox"])')?.focus();
    }
  }, []);
  return (
    <dialog
      ref={ref}
      className={large ? 'modale large' : 'modale'}
      onCancel={(e) => { e.preventDefault(); onFermer(); }}
      aria-label={titre}
    >
      <div className="modale-titre">
        <h2>{titre}</h2>
        <BoutonIcone icone={X} libelle="Fermer" onClick={onFermer} />
      </div>
      <div className="modale-corps">{children}</div>
      {pied && <div className="modale-pied">{pied}</div>}
    </dialog>
  );
}

/** Fenêtre de saisie : affiche l'erreur renvoyée par `onValider` sans perdre la saisie. */
export function Formulaire({ titre, onFermer, onValider, libelle = 'Enregistrer', large, children }) {
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const id = useRef(`f${Math.random().toString(36).slice(2)}`).current;
  async function soumettre(e) {
    e.preventDefault();
    setOccupe(true);
    setErreur('');
    try {
      await onValider(e.nativeEvent.submitter?.value);
    } catch (error) {
      setErreur(error.message);
    } finally {
      setOccupe(false);
    }
  }
  return (
    <Modale
      titre={titre}
      onFermer={onFermer}
      large={large}
      pied={(
        <>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          <Bouton onClick={onFermer}>Annuler</Bouton>
          <button type="submit" form={id} className="bouton primaire" disabled={occupe}>{libelle}</button>
        </>
      )}
    >
      <form id={id} onSubmit={soumettre}>{children}</form>
    </Modale>
  );
}

/** Lie des champs de formulaire à un objet d'état. */
export function useSaisie(initial) {
  const [valeurs, setValeurs] = useState(initial);
  const lier = (nom) => ({
    name: nom,
    value: valeurs[nom] ?? '',
    onChange: (e) => setValeurs((v) => ({ ...v, [nom]: e.target.value })),
  });
  const changer = (nom, valeur) => setValeurs((v) => ({ ...v, [nom]: valeur }));
  return { valeurs, lier, changer, setValeurs };
}

export function Champ({ label, aide, large, children }) {
  return (
    <label className={large ? 'champ large' : 'champ'}>
      <span>{label}</span>
      {children}
      {aide && <small>{aide}</small>}
    </label>
  );
}

export const Choix = ({ options, vide, ...props }) => (
  <select {...props}>
    {vide !== undefined && <option value="">{vide}</option>}
    {options.map((o) => {
      const [valeur, texte] = Array.isArray(o) ? o : [o, o];
      return <option key={valeur} value={valeur}>{texte}</option>;
    })}
  </select>
);

export function Recherche({ value, onChange, placeholder = 'Rechercher' }) {
  return (
    <div className="recherche">
      <Search size={16} aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

export function Onglets({ valeur, onChange, options }) {
  return (
    <div className="onglets" role="tablist">
      {options.map(([cle, texte]) => (
        <button key={cle} type="button" role="tab" aria-selected={valeur === cle} onClick={() => onChange(cle)}>
          {texte}
        </button>
      ))}
    </div>
  );
}

export const Etiquette = ({ ton = 'neutre', children }) => <span className={`etiquette ${ton}`}>{children}</span>;

export function Vide({ titre, children }) {
  return (
    <div className="vide">
      <h3>{titre}</h3>
      {children}
    </div>
  );
}

/**
 * Tableau paginé.
 * colonnes : [{ titre, rendu(ligne), classe }]
 */
export function Tableau({ colonnes, lignes, onLigne, vide, parPage = 20, cle = (l) => l.id }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(Math.ceil(lignes.length / parPage), 1);
  const courante = Math.min(page, pages - 1);
  if (!lignes.length) return vide ?? <Vide titre="Aucun résultat" />;
  return (
    <div className="panneau sans-marge">
      <div className="defilement">
        <table>
          <thead>
            <tr>{colonnes.map((c) => <th key={c.titre} className={c.classe}>{c.titre}</th>)}</tr>
          </thead>
          <tbody>
            {lignes.slice(courante * parPage, (courante + 1) * parPage).map((ligne) => (
              <tr
                key={cle(ligne)}
                className={onLigne ? 'cliquable' : undefined}
                onClick={onLigne ? () => onLigne(ligne) : undefined}
                tabIndex={onLigne ? 0 : undefined}
                onKeyDown={onLigne ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onLigne(ligne); } : undefined}
              >
                {colonnes.map((c) => <td key={c.titre} className={c.classe}>{c.rendu(ligne)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pagination">
          <span>{courante * parPage + 1} à {Math.min((courante + 1) * parPage, lignes.length)} sur {lignes.length}</span>
          <BoutonIcone icone={ChevronLeft} libelle="Page précédente" disabled={courante === 0} onClick={() => setPage(courante - 1)} />
          <BoutonIcone icone={ChevronRight} libelle="Page suivante" disabled={courante >= pages - 1} onClick={() => setPage(courante + 1)} />
        </div>
      )}
    </div>
  );
}
