import { html, enTete, signature, document_ } from './base.js';
import { argent, nombre, dateCourte, dateLongue, nomComplet, enLettres } from '../lib/format.js';
import { libelleMois, moisCourt, MOIS } from '../../electron/shared/constants.js';

const nomMonnaie = (m) => (m === 'Ar' ? 'ariary' : m);

const ecolageDe = (cle) => {
  const mois = libelleMois(cle).toLowerCase();
  return `Écolage ${/^[aeiouéû]/.test(mois) ? 'd’' : 'de '}${mois}`;
};

/** Reçu en deux exemplaires sur une page : famille et établissement. */
export function recu(params, lignes) {
  const p = lignes[0];
  const total = lignes.reduce((s, l) => s + l.montant, 0);
  const exemplaire = (destinataire) => html`<section class="insecable">
    ${enTete(params)}
    <h1>Reçu d’écolage n° ${p.recu}</h1>
    <p class="sous-titre">Exemplaire ${destinataire}</p>
    <p>Reçu de la famille de <strong>${nomComplet(p)}</strong> (matricule ${p.matricule}, classe ${p.classe}),
      le ${dateLongue(p.date_paiement)}, par ${p.mode.toLowerCase()}.</p>
    <table>
      <thead><tr><th>Désignation</th><th class="n">Montant</th></tr></thead>
      <tbody>${lignes.map((l) => html`<tr>
        <td>${l.mois === 'inscription' ? libelleMois(l.mois) : ecolageDe(l.mois)}</td>
        <td class="n">${argent(l.montant, params.monnaie)}</td></tr>`)}
        <tr class="total"><td>Total</td><td class="n">${argent(total, params.monnaie)}</td></tr>
      </tbody>
    </table>
    <p>Arrêté à la somme de <strong>${enLettres(total)} ${nomMonnaie(params.monnaie)}</strong>.</p>
    ${p.note ? html`<p>Note : ${p.note}</p>` : ''}
    <div class="signature" style="margin-top:10px"><div style="min-height:52px">La famille</div><div style="min-height:52px">La caisse</div></div>
  </section>`;
  return document_(`Reçu ${p.recu}`, html`
    ${exemplaire('de la famille')}
    <div style="border-top:1.5px dashed #6b7a80;margin:14px 0"></div>
    ${exemplaire('de l’établissement')}
  `);
}

export function impayes(params, lignes, intitule) {
  const total = lignes.reduce((s, l) => s + l.arriere, 0);
  return document_(`Impayés - ${intitule}`, html`
    ${enTete(params)}
    <h1>État des impayés d’écolage</h1>
    <p class="sous-titre">${intitule} — ${lignes.length} élève(s)</p>
    <table>
      <thead><tr><th>Élève</th><th>Classe</th><th>Mois non soldés</th><th>Tuteur</th><th>Téléphone</th><th class="n">Reste dû</th></tr></thead>
      <tbody>${lignes.map((l) => html`<tr>
        <td>${nomComplet(l)}</td><td>${l.classe}</td>
        <td>${[l.inscription, ...l.cases].filter((c) => c.echu && c.reste > 0)
    .map((c) => (c.mois === 'inscription' ? 'Inscription' : MOIS[Number(c.mois.slice(5)) - 1])).join(', ')}</td>
        <td>${l.tuteur}</td><td>${l.telephone_tuteur}</td><td class="n">${argent(l.arriere, params.monnaie)}</td>
      </tr>`)}
      <tr class="total"><td colspan="5">Total</td><td class="n">${argent(total, params.monnaie)}</td></tr></tbody>
    </table>
    ${signature(params)}
  `, { paysage: true });
}

export function journal(params, paiements, intitule) {
  const total = paiements.reduce((s, p) => s + p.montant, 0);
  const parMode = new Map();
  for (const p of paiements) parMode.set(p.mode, (parMode.get(p.mode) ?? 0) + p.montant);
  return document_(`Journal des encaissements - ${intitule}`, html`
    ${enTete(params)}
    <h1>Journal des encaissements</h1>
    <p class="sous-titre">${intitule}</p>
    <table>
      <thead><tr><th>Date</th><th>Reçu</th><th>Élève</th><th>Classe</th><th>Objet</th><th>Mode</th><th class="n">Montant</th></tr></thead>
      <tbody>${paiements.map((p) => html`<tr>
        <td>${dateCourte(p.date_paiement)}</td><td>${p.recu}</td><td>${nomComplet(p)}</td><td>${p.classe}</td>
        <td>${libelleMois(p.mois)}</td><td>${p.mode}</td><td class="n">${argent(p.montant, params.monnaie)}</td></tr>`)}
        <tr class="total"><td colspan="6">Total</td><td class="n">${argent(total, params.monnaie)}</td></tr>
      </tbody>
    </table>
    <h2>Répartition par mode de paiement</h2>
    <table style="width:55%">${[...parMode].map(([mode, m]) => html`<tr><td>${mode}</td><td class="n">${argent(m, params.monnaie)}</td></tr>`)}</table>
    ${signature(params)}
  `);
}

export function registreEcolage(params, mois, lignes, intitule) {
  const cellule = (c) => {
    if (c.etat === 'paye') return html`<td class="c" style="background:#dcefe4">Payé</td>`;
    if (c.etat === 'partiel') return html`<td class="c" style="background:#fbeec3">${nombre(c.paye)}</td>`;
    if (c.etat === 'impaye') return html`<td class="c" style="background:#f6dbd5">Dû</td>`;
    return html`<td class="c">${c.etat === 'exempt' ? '—' : ''}</td>`;
  };
  return document_(`Registre d'écolage - ${intitule}`, html`
    ${enTete(params)}
    <h1>Registre d’écolage</h1>
    <p class="sous-titre">${intitule}</p>
    <table style="font-size:8pt">
      <thead><tr><th>Élève</th><th>Classe</th><th class="c">Inscr.</th>
        ${mois.map((m) => html`<th class="c">${moisCourt(m)}</th>`)}
        <th class="n">Arriéré</th></tr></thead>
      <tbody>${lignes.map((l) => html`<tr><td>${nomComplet(l)}</td><td>${l.classe}</td>
        ${cellule(l.inscription)}${l.cases.map(cellule)}<td class="n">${l.arriere ? nombre(l.arriere) : ''}</td></tr>`)}</tbody>
    </table>
    <p>Montants en ${params.monnaie}. Les montants dans les cases jaunes sont des paiements partiels.</p>
  `, { paysage: true });
}

function bulletin(params, s) {
  const vacataire = s.type_contrat === 'vacataire';
  const m = (v) => argent(v, params.monnaie);
  return html`
    ${enTete(params)}
    <h1>Fiche de paie</h1>
    <p class="sous-titre">${libelleMois(s.mois)}</p>
    <table class="fiche">
      <tr><th>Professeur</th><td>${nomComplet(s)}</td></tr>
      <tr><th>Matricule</th><td>${s.matricule}</td></tr>
      <tr><th>N° CIN</th><td>${s.cin || '—'}</td></tr>
      <tr><th>Contrat</th><td>${vacataire ? 'Vacataire' : 'Permanent'}</td></tr>
    </table>
    <h2>Détail</h2>
    <table>
      <thead><tr><th>Rubrique</th><th class="n">Gains</th><th class="n">Retenues</th></tr></thead>
      <tbody>
        <tr><td>${vacataire ? `Heures d’enseignement : ${nombre(s.heures)} h × ${m(s.taux_horaire)}` : 'Salaire mensuel de base'}</td><td class="n">${m(s.base)}</td><td></td></tr>
        ${s.primes ? html`<tr><td>Primes et indemnités</td><td class="n">${m(s.primes)}</td><td></td></tr>` : ''}
        ${s.cotisations ? html`<tr><td>Retenues sociales</td><td></td><td class="n">${m(s.cotisations)}</td></tr>` : ''}
        ${s.retenues ? html`<tr><td>Autres retenues (avances, absences, impôt)</td><td></td><td class="n">${m(s.retenues)}</td></tr>` : ''}
        <tr class="total"><td>Totaux</td><td class="n">${m(s.base + s.primes)}</td><td class="n">${m(s.cotisations + s.retenues)}</td></tr>
        <tr class="total"><td>Net à payer</td><td class="n" colspan="2" style="font-size:13pt">${m(s.net)}</td></tr>
      </tbody>
    </table>
    <p>Arrêtée à la somme de <strong>${enLettres(s.net)} ${nomMonnaie(params.monnaie)}</strong>.</p>
    <p>${s.statut === 'paye' ? `Payée le ${dateLongue(s.date_paiement)} par ${String(s.mode).toLowerCase()}${s.compte ? ` (${s.compte})` : ''}.` : 'En attente de paiement.'}</p>
    ${s.note ? html`<p>Note : ${s.note}</p>` : ''}
    ${signature(params, 'L’intéressé(e)')}
  `;
}

export function fichesDePaie(params, fiches) {
  const nom = fiches.length === 1
    ? `Fiche de paie ${nomComplet(fiches[0])} ${fiches[0].mois}`
    : `Fiches de paie ${fiches[0].mois}`;
  return document_(nom, fiches.map((f, i) => html`<div class="${i ? 'page' : ''}">${bulletin(params, f)}</div>`));
}

export function etatDePaie(params, fiches, mois) {
  const somme = (cle) => fiches.reduce((s, f) => s + f[cle], 0);
  return document_(`État de paie ${mois}`, html`
    ${enTete(params)}
    <h1>État de paie des professeurs</h1>
    <p class="sous-titre">${libelleMois(mois)}</p>
    <table>
      <thead><tr><th>Professeur</th><th>Contrat</th><th class="n">Base</th><th class="n">Primes</th>
        <th class="n">Retenues sociales</th><th class="n">Autres</th><th class="n">Net</th><th>Paiement</th><th style="width:110px">Émargement</th></tr></thead>
      <tbody>${fiches.map((f) => html`<tr style="height:27px">
        <td>${nomComplet(f)}</td><td>${f.type_contrat === 'vacataire' ? 'Vacataire' : 'Permanent'}</td>
        <td class="n">${nombre(f.base)}</td><td class="n">${nombre(f.primes)}</td><td class="n">${nombre(f.cotisations)}</td>
        <td class="n">${nombre(f.retenues)}</td><td class="n"><strong>${nombre(f.net)}</strong></td>
        <td>${f.statut === 'paye' ? `Payé le ${dateCourte(f.date_paiement)}` : 'En attente'}</td><td></td></tr>`)}
        <tr class="total"><td colspan="2">Total (${params.monnaie})</td><td class="n">${nombre(somme('base'))}</td>
          <td class="n">${nombre(somme('primes'))}</td><td class="n">${nombre(somme('cotisations'))}</td>
          <td class="n">${nombre(somme('retenues'))}</td><td class="n">${nombre(somme('net'))}</td><td colspan="2"></td></tr>
      </tbody>
    </table>
    ${signature(params)}
  `, { paysage: true });
}
