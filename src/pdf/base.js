// Gabarit commun à tous les documents imprimés.
import { dateLongue } from '../lib/format.js';
import { aujourdHui } from '../../electron/shared/constants.js';

const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class Html {
  constructor(valeur) { this.valeur = valeur; }
  toString() { return this.valeur; }
}

const convertir = (v) => {
  if (v instanceof Html) return v.valeur;
  if (Array.isArray(v)) return v.map(convertir).join('');
  if (v === null || v === undefined || v === false) return '';
  return String(v).replace(/[&<>"']/g, (c) => ENTITES[c]);
};

/** Gabarit HTML : toute valeur insérée est échappée, sauf un autre gabarit. */
export const html = (morceaux, ...valeurs) => new Html(
  morceaux.reduce((s, m, i) => s + m + (i < valeurs.length ? convertir(valeurs[i]) : ''), ''),
);

const STYLE = `
* { box-sizing: border-box; }
body { margin: 0; font: 10.5pt/1.45 'Segoe UI', Arial, sans-serif; color: #17252a; }
h1, h2, h3 { font-family: Cambria, Georgia, serif; margin: 0; }
h1 { font-size: 17pt; text-align: center; margin: 14px 0 2px; }
h2 { font-size: 12.5pt; margin: 16px 0 6px; color: #1f3a3d; }
p { margin: 6px 0; }
.sous-titre { text-align: center; color: #52656b; margin: 0 0 14px; }
.tete { display: flex; align-items: center; gap: 14px; border-bottom: 2.5px solid #1f3a3d; padding-bottom: 8px; }
.tete img { max-height: 62px; max-width: 90px; }
.tete .nom { font: 700 14pt Cambria, Georgia, serif; }
.tete small { display: block; color: #52656b; font-size: 8.5pt; }
.tete .droite { margin-left: auto; text-align: right; }
table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th, td { border: 1px solid #b9c8c6; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #e6eeec; font-weight: 600; }
.n { text-align: right; white-space: nowrap; }
.c { text-align: center; }
tfoot td, tr.total td { font-weight: 700; background: #f2f6f5; }
.fiche th { width: 34%; }
.signature { display: flex; justify-content: space-between; margin-top: 28px; break-inside: avoid; }
.signature div { min-width: 200px; text-align: center; min-height: 80px; }
.page { break-before: page; }
.insecable { break-inside: avoid; }
.texte { white-space: pre-wrap; font-size: 11.5pt; line-height: 1.6; }
.encadre { border: 1.5px solid #1f3a3d; padding: 8px 12px; margin: 10px 0; }
`;

export function enTete(params) {
  const contact = [params.telephone, params.email].filter(Boolean).join(' — ');
  return html`<div class="tete">
    ${params.logo ? html`<img src="${params.logo}" alt="">` : ''}
    <div>
      <div class="nom">${params.etablissement}</div>
      ${params.devise_etablissement ? html`<small><i>${params.devise_etablissement}</i></small>` : ''}
      <small>${[params.adresse, params.ville].filter(Boolean).join(', ')}</small>
      <small>${contact}</small>
    </div>
    <div class="droite">
      <small>Année scolaire ${params.annee_scolaire}</small>
      <small>Édité le ${dateLongue(aujourdHui())}</small>
    </div>
  </div>`;
}

export const signature = (params, gauche = '') => html`<div class="signature">
  <div>${gauche}</div>
  <div>${params.ville ? `Fait à ${params.ville}, le ` : 'Le '}${dateLongue(aujourdHui())}<br>
    <strong>Le Proviseur</strong><br><br><br>${params.proviseur}</div>
</div>`;

export function document_(nom, corps, { paysage = false, style = '' } = {}) {
  const page = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>${convertir(nom)}</title><style>${STYLE}${style}</style></head><body>${convertir(corps)}</body></html>`;
  return { nom, paysage, html: page };
}
