import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

/** Charge le résultat d'un service et permet de le recharger après une modification. */
export function useDonnees(nom, params) {
  const [etat, setEtat] = useState({ data: undefined, erreur: null });
  const demande = useRef(0);
  const cle = JSON.stringify(params ?? null);
  const recharger = useCallback(async () => {
    const numero = ++demande.current;
    try {
      const data = await api(nom, JSON.parse(cle) ?? undefined);
      if (numero === demande.current) setEtat({ data, erreur: null });
    } catch (error) {
      if (numero === demande.current) setEtat((e) => ({ ...e, erreur: error.message }));
    }
  }, [nom, cle]);
  useEffect(() => {
    recharger();
  }, [recharger]);
  return { ...etat, recharger };
}
