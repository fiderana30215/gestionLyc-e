import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard, GraduationCap, Presentation, School, CalendarClock, CalendarDays, ClipboardCheck,
  Megaphone, Wallet, Banknote, Settings, Lock,
} from 'lucide-react';
import { api } from './lib/api.js';
import { AUTEUR } from '../electron/shared/constants.js';
import { AppContext } from './lib/contexte.jsx';
import { Bouton, Modale } from './components/ui.jsx';
import TableauDeBord from './pages/TableauDeBord.jsx';
import Eleves from './pages/Eleves.jsx';
import Professeurs from './pages/Professeurs.jsx';
import Classes from './pages/Classes.jsx';
import EmploiDuTemps from './pages/EmploiDuTemps.jsx';
import Agenda from './pages/Agenda.jsx';
import Annonces from './pages/Annonces.jsx';
import Ecolage from './pages/Ecolage.jsx';
import Salaires from './pages/Salaires.jsx';
import Parametres from './pages/Parametres.jsx';
import Notes from './pages/Notes.jsx';

const MENU = [
  { pages: [['accueil', 'Tableau de bord', LayoutDashboard, TableauDeBord]] },
  {
    groupe: 'Scolarité',
    pages: [
      ['eleves', 'Élèves', GraduationCap, Eleves],
      ['professeurs', 'Professeurs', Presentation, Professeurs],
      ['classes', 'Classes et matières', School, Classes],
      ['notes', 'Notes et moyennes', ClipboardCheck, Notes],
    ],
  },
  {
    groupe: 'Organisation',
    pages: [
      ['edt', 'Emploi du temps', CalendarClock, EmploiDuTemps],
      ['agenda', 'Agenda de l’année', CalendarDays, Agenda],
      ['annonces', 'Annonces et nouvelles', Megaphone, Annonces],
    ],
  },
  {
    groupe: 'Finances',
    pages: [
      ['ecolage', 'Écolage', Wallet, Ecolage],
      ['salaires', 'Salaires', Banknote, Salaires],
    ],
  },
  { pages: [['parametres', 'Paramètres', Settings, Parametres]] },
];
const PAGES = new Map(MENU.flatMap((g) => g.pages).map((p) => [p[0], p]));

const Signature = () => (
  <footer className="signature-app">Conçu et réalisé par <strong>{AUTEUR}</strong></footer>
);

function Verrou({ onOuvert }) {
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  async function ouvrir(e) {
    e.preventDefault();
    setOccupe(true);
    try {
      await api('securite.deverrouiller', { motDePasse });
      onOuvert();
    } catch (error) {
      setErreur(error.message);
      setMotDePasse('');
    } finally {
      setOccupe(false);
    }
  }
  return (
    <main className="verrou">
      <form onSubmit={ouvrir}>
        <School size={40} aria-hidden="true" />
        <h1>Gestion Scolaire</h1>
        <label className="champ">
          <span>Mot de passe du proviseur</span>
          <input type="password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoFocus />
        </label>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <button type="submit" className="bouton primaire" disabled={occupe || !motDePasse}>Ouvrir</button>
      </form>
      <Signature />
    </main>
  );
}

export default function App() {
  const [verrouille, setVerrouille] = useState(null);
  const [params, setParams] = useState(null);
  const [route, setRoute] = useState(() => {
    const id = window.location.hash.slice(1);
    return { page: PAGES.has(id) ? id : 'accueil', options: {} };
  });
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState(null);
  const [erreurDemarrage, setErreurDemarrage] = useState('');
  const compteur = useRef(0);

  const rechargerParams = useCallback(async () => setParams(await api('parametres.lire')), []);

  const demarrer = useCallback(async () => {
    try {
      const { verrouille: ferme } = await api('securite.etat');
      if (!ferme) await rechargerParams();
      setVerrouille(ferme);
    } catch (error) {
      setErreurDemarrage(error.message);
    }
  }, [rechargerParams]);

  useEffect(() => { demarrer(); }, [demarrer]);

  const contexte = useMemo(() => {
    const notifier = (texte, type = 'succes') => {
      const id = ++compteur.current;
      setMessages((m) => [...m.slice(-2), { id, texte, type }]);
      setTimeout(() => setMessages((m) => m.filter((x) => x.id !== id)), type === 'erreur' ? 8000 : 4500);
    };
    /** Exécute une action et annonce le résultat. Renvoie true en cas de succès. */
    const agir = async (fn, succes) => {
      try {
        const resultat = await fn();
        const message = typeof succes === 'function' ? succes(resultat) : succes;
        if (message) notifier(message);
        return true;
      } catch (error) {
        notifier(error.message, 'erreur');
        return false;
      }
    };
    const exporter = (document) => agir(async () => {
      const chemin = await api('pdf.exporter', document);
      if (chemin) notifier(`PDF enregistré : ${chemin.split(/[\\/]/).pop()}`);
    });
    return {
      notifier,
      agir,
      exporter,
      confirmer: (demande) => new Promise((resolve) => setQuestion({ ...demande, resolve })),
      allerA: (page, options = {}) => {
        window.location.hash = page;
        setRoute({ page, options });
        window.scrollTo(0, 0);
      },
    };
  }, []);

  const repondre = (reponse) => {
    question.resolve(reponse);
    setQuestion(null);
  };

  if (erreurDemarrage) return <main className="verrou"><p className="erreur">{erreurDemarrage}</p></main>;
  if (verrouille === null) return null;
  if (verrouille) return <Verrou onOuvert={demarrer} />;
  if (!params) return null;

  const Page = PAGES.get(route.page)[3];

  return (
    <AppContext.Provider value={{ ...contexte, params, rechargerParams }}>
      <div className="application">
        <nav className="menu" aria-label="Menu principal">
          <div className="marque">
            {params.logo ? <img src={params.logo} alt="" /> : <School size={30} aria-hidden="true" />}
            <div>
              <strong>{params.etablissement}</strong>
              <span>Année scolaire {params.annee_scolaire}</span>
            </div>
          </div>
          <div className="liens">
            {MENU.map((g) => (
              <div key={g.pages[0][0]} className="groupe">
                {g.groupe && <h2>{g.groupe}</h2>}
                {g.pages.map(([id, libelle, Icone]) => (
                  <button
                    key={id}
                    type="button"
                    aria-current={route.page === id ? 'page' : undefined}
                    onClick={() => contexte.allerA(id)}
                  >
                    <span className={`icone-menu icone-${id}`}>
                      <Icone size={18} aria-hidden="true" />
                    </span>
                    {libelle}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="verrouiller"
            onClick={() => contexte.agir(async () => {
              if (await api('securite.verrouiller')) setVerrouille(true);
              else {
                contexte.notifier('Définissez d’abord un mot de passe dans les paramètres.', 'erreur');
                contexte.allerA('parametres', { onglet: 'securite' });
              }
            })}
          >
            <Lock size={16} aria-hidden="true" /> Verrouiller
          </button>
        </nav>
        <main className="contenu">
          <Page key={route.page + JSON.stringify(route.options)} options={route.options} />
          <Signature />
        </main>
      </div>

      {question && (
        <Modale
          titre={question.titre}
          onFermer={() => repondre(false)}
          pied={(
            <>
              <Bouton onClick={() => repondre(false)}>Annuler</Bouton>
              <Bouton variante={question.danger ? 'primaire rouge' : 'primaire'} onClick={() => repondre(true)}>
                {question.libelle ?? 'Confirmer'}
              </Bouton>
            </>
          )}
        >
          <p>{question.message}</p>
        </Modale>
      )}

      <div className="messages" aria-live="polite" popover="manual" ref={(el) => {
        // Placés dans la couche supérieure pour rester visibles au-dessus des fenêtres de saisie.
        if (!el) return;
        if (el.matches(':popover-open')) el.hidePopover();
        if (messages.length) el.showPopover();
      }}
      >
        {messages.map((m) => (
          <div key={m.id} className={`message ${m.type}`}>{m.texte}</div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
