import { html, enTete, signature, document_ } from './base.js';
import { dateLongue, periode, nomComplet } from '../lib/format.js';
import { JOURS, MOIS, TYPES_EVENEMENT } from '../../electron/shared/constants.js';
import { apresPause } from '../components/GrilleSemaine.jsx';
import { moisDeLAgenda, joursDuMois, evenementsDuJour } from '../lib/calendrier.js';

/** @param grilles [{ titre, seances, vue: 'classe' | 'prof' }] — une page par grille. */
export function emploisDuTemps(params, grilles, nom) {
  const { jours, creneaux, fermes } = params;
  const page = ({ titre, seances, vue }, i) => html`<div class="${i ? 'page' : ''}">
    ${enTete(params)}
    <h1>Emploi du temps — ${titre}</h1>
    <p class="sous-titre">${seances.length} heure(s) par semaine</p>
    <table class="edt">
      <thead><tr><th style="width:70px">Horaire</th>${jours.map((j) => html`<th class="c">${JOURS[j]}</th>`)}</tr></thead>
      <tbody>${creneaux.map((c, index) => html`
        ${apresPause(creneaux, index) ? html`<tr class="pause"><td colspan="${jours.length + 1}"></td></tr>` : ''}
        <tr><th>${c.debut} – ${c.fin}</th>${jours.map((j) => {
    if (fermes.includes(`${j}-${index}`)) return html`<td style="background:#e3e8e7"></td>`;
    const s = seances.find((x) => x.jour === j && x.creneau === index);
    if (!s) return html`<td></td>`;
    const detail = vue === 'classe'
      ? [s.prof_nom, s.prof_prenom?.split(' ')[0]].filter(Boolean).join(' ')
      : `${s.classe}${s.salle ? ` — ${s.salle}` : ''}`;
    return html`<td class="c" style="border-left:4px solid ${s.couleur}"><strong>${s.matiere}</strong><br><span>${detail}</span></td>`;
  })}</tr>`)}</tbody>
    </table>
  </div>`;
  return document_(nom, grilles.map(page), {
    paysage: true,
    style: '.edt{table-layout:fixed}.edt td{height:44px;vertical-align:middle;font-size:8.5pt}.edt .pause td{height:6px;background:#1f3a3d;padding:0}',
  });
}

export function calendrierAnnuel(params, evenements) {
  const mois = moisDeLAgenda(params);
  const bloc = (m) => {
    const [a, numero] = m.split('-').map(Number);
    return html`<div class="mois"><h3>${MOIS[numero - 1]} ${a}</h3><div class="jours">
      ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l) => html`<b>${l}</b>`)}
      ${joursDuMois(m).map((jour) => {
    if (!jour) return html`<span></span>`;
    const e = evenementsDuJour(evenements, jour)[0];
    return html`<span style="${e ? `background:${TYPES_EVENEMENT[e.type].couleur};color:#fff;font-weight:700` : ''}">${Number(jour.slice(8))}</span>`;
  })}</div></div>`;
  };
  const dansLAnnee = evenements.filter((e) => e.date_fin.slice(0, 7) >= mois[0] && e.date_debut.slice(0, 7) <= mois[11]);
  return document_(`Agenda ${params.annee_scolaire}`, html`
    ${enTete(params)}
    <h1>Agenda de l’année scolaire ${params.annee_scolaire}</h1>
    <div class="annee">${mois.map(bloc)}</div>
    <div class="legende">${Object.values(TYPES_EVENEMENT).map((t) => html`<span><i style="background:${t.couleur}"></i>${t.libelle}</span>`)}</div>
    <div class="page">
      <h2>Détail des événements</h2>
      ${tableEvenements(dansLAnnee)}
      ${signature(params)}
    </div>
  `, {
    paysage: true,
    style: `.annee{display:grid;grid-template-columns:repeat(4,1fr);gap:9px 16px;margin-top:8px}
      .mois h3{font-size:9.5pt;text-transform:capitalize;margin-bottom:2px}
      .jours{display:grid;grid-template-columns:repeat(7,1fr);font-size:7pt;line-height:1.45;text-align:center}
      .legende{display:flex;flex-wrap:wrap;gap:12px;margin-top:10px;font-size:8pt}
      .legende i{display:inline-block;width:9px;height:9px;margin-right:4px}`,
  });
}

const tableEvenements = (liste) => html`<table>
  <thead><tr><th>Dates</th><th>Événement</th><th>Type</th><th>Public</th><th>Lieu</th></tr></thead>
  <tbody>${liste.map((e) => html`<tr>
    <td>${periode(e.date_debut, e.date_fin)}</td><td><strong>${e.titre}</strong>${e.description ? html`<br>${e.description}` : ''}</td>
    <td>${TYPES_EVENEMENT[e.type]?.libelle}</td><td>${e.public}</td><td>${e.lieu}</td></tr>`)}</tbody>
</table>`;

export const listeEvenements = (params, liste, intitule) => document_(`Événements - ${intitule}`, html`
  ${enTete(params)}
  <h1>Liste des événements</h1>
  <p class="sous-titre">${intitule}</p>
  ${tableEvenements(liste)}
  ${signature(params)}
`, { paysage: true });

const corps = (p) => html`
  <h1 style="margin-top:24px">${p.titre}</h1>
  <p class="sous-titre">${p.type} du ${dateLongue(p.date_publication)} — Destinataires : ${p.public}</p>
  ${p.important ? html`<p class="encadre c"><strong>Important</strong></p>` : ''}
  <div class="texte">${p.contenu}</div>`;

export const publication = (params, p) => document_(`${p.type} - ${p.titre}`, html`
  ${enTete(params)}
  ${corps(p)}
  <div class="signature"><div></div><div><strong>${p.auteur || nomComplet({ nom: params.proviseur })}</strong></div></div>
`);

export const recueil = (params, liste) => document_('Recueil des annonces et nouvelles', html`
  ${enTete(params)}
  ${liste.map((p) => html`<article class="insecable" style="border-bottom:1px solid #b9c8c6;padding-bottom:10px">
    ${corps(p)}${p.auteur ? html`<p style="text-align:right"><i>${p.auteur}</i></p>` : ''}</article>`)}
`);
