// Contrôle et nettoyage des données reçues de l'interface.
export class ErreurSaisie extends Error {}

export function texte(value, label, { requis = false, max = 500 } = {}) {
  const result = value == null ? '' : String(value).trim();
  if (requis && !result) throw new ErreurSaisie(`${label} : champ obligatoire.`);
  if (result.length > max) throw new ErreurSaisie(`${label} : ${max} caractères au maximum.`);
  return result || null;
}

export function entier(value, label, { min = 0, max = 1e12, defaut = 0 } = {}) {
  if (value === '' || value == null) return defaut;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new ErreurSaisie(`${label} : nombre invalide.`);
  const result = Math.round(number);
  if (result < min || result > max) {
    throw new ErreurSaisie(`${label} : la valeur doit être entre ${min} et ${max}.`);
  }
  return result;
}

export function date(value, label, { requis = false } = {}) {
  const result = texte(value, label, { requis });
  if (result === null) return null;
  const instant = /^\d{4}-\d{2}-\d{2}$/.test(result) ? new Date(`${result}T00:00:00Z`) : null;
  const valide = instant && !Number.isNaN(instant.getTime()) && instant.toISOString().startsWith(result);
  if (!valide) throw new ErreurSaisie(`${label} : date invalide.`);
  return result;
}

export function parmi(value, choix, label, defaut = choix[0]) {
  if (value === '' || value == null) return defaut;
  if (!choix.includes(value)) throw new ErreurSaisie(`${label} : valeur non reconnue.`);
  return value;
}

export function image(value, label) {
  if (!value) return null;
  const result = String(value);
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(result)) {
    throw new ErreurSaisie(`${label} : format d’image non pris en charge (PNG, JPEG ou WebP).`);
  }
  if (result.length > 1_500_000) throw new ErreurSaisie(`${label} : image trop lourde.`);
  return result;
}
