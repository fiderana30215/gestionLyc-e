import { html, enTete, signature, document_ } from './base.js';
import { dateCourte, dateLongue, nomComplet, argent } from '../lib/format.js';
import { JOURS } from '../../electron/shared/constants.js';

export function listeEleves(params, eleves, intitule) {
  return document_(`Liste des élèves - ${intitule}`, html`
    ${enTete(params)}
    <h1>Liste des élèves</h1>
    <p class="sous-titre">${intitule} — ${eleves.length} élève(s)</p>
    <table>
      <thead><tr><th class="c">N°</th><th>Matricule</th><th>Nom et prénom</th><th class="c">Sexe</th>
        <th>Né(e) le</th><th>Classe</th><th>Tuteur</th><th>Téléphone</th></tr></thead>
      <tbody>${eleves.map((e, i) => html`<tr>
        <td class="c">${i + 1}</td><td>${e.matricule}</td><td>${nomComplet(e)}</td><td class="c">${e.sexe}</td>
        <td>${dateCourte(e.date_naissance)}</td><td>${e.classe}</td><td>${e.tuteur}</td><td>${e.telephone_tuteur}</td>
      </tr>`)}</tbody>
    </table>
    <p>Garçons : ${eleves.filter((e) => e.sexe === 'M').length} — Filles : ${eleves.filter((e) => e.sexe === 'F').length}</p>
  `, { paysage: true });
}

const ligne = (label, valeur) => html`<tr><th>${label}</th><td>${valeur || '—'}</td></tr>`;

export function ficheEleve(params, e) {
  return document_(`Fiche élève - ${nomComplet(e)}`, html`
    ${enTete(params)}
    <h1>Fiche individuelle de l’élève</h1>
    <p class="sous-titre">Matricule ${e.matricule}</p>
    ${e.photo ? html`<p class="c"><img src="${e.photo}" alt="" style="max-height:130px;border:1px solid #b9c8c6"></p>` : ''}
    <h2>Identité</h2>
    <table class="fiche">
      ${ligne('Nom', e.nom)}${ligne('Prénom', e.prenom)}${ligne('Sexe', e.sexe === 'F' ? 'Féminin' : 'Masculin')}
      ${ligne('Date de naissance', dateLongue(e.date_naissance))}${ligne('Lieu de naissance', e.lieu_naissance)}
      ${ligne('Adresse', e.adresse)}
    </table>
    <h2>Famille</h2>
    <table class="fiche">
      ${ligne('Père', e.nom_pere)}${ligne('Mère', e.nom_mere)}${ligne('Tuteur', e.tuteur)}${ligne('Téléphone', e.telephone_tuteur)}
    </table>
    <h2>Scolarité</h2>
    <table class="fiche">
      ${ligne('Classe', e.classe)}${ligne('Date d’inscription', dateLongue(e.date_inscription))}
      ${ligne('Réduction sur l’écolage', e.reduction ? `${e.reduction} %` : 'Aucune')}
      ${ligne('Observations', e.observations)}
    </table>
    ${signature(params)}
  `);
}

export function certificatScolarite(params, e) {
  const f = e.sexe === 'F';
  return document_(`Certificat de scolarité - ${nomComplet(e)}`, html`
    ${enTete(params)}
    <h1 style="margin:46px 0 36px">Certificat de scolarité</h1>
    <div style="font-size:12.5pt;line-height:2">
      <p>Je soussigné(e), ${params.proviseur || '……………………………'}, Proviseur de l’établissement ${params.etablissement}, certifie que :</p>
      <p style="text-align:center;font-size:15pt"><strong>${nomComplet(e)}</strong></p>
      <p>${f ? 'née' : 'né'} le ${dateLongue(e.date_naissance) || '…………………'} à ${e.lieu_naissance || '…………………'},
      matricule ${e.matricule}, est ${f ? 'inscrite' : 'inscrit'} en classe de <strong>${e.classe}</strong>
      au titre de l’année scolaire ${params.annee_scolaire}, depuis le ${dateLongue(e.date_inscription)}.</p>
      <p>Le présent certificat est délivré pour servir et valoir ce que de droit.</p>
    </div>
    ${signature(params)}
  `);
}

export function listeProfesseurs(params, profs) {
  return document_('Liste des professeurs', html`
    ${enTete(params)}
    <h1>Liste des professeurs</h1>
    <p class="sous-titre">${profs.length} professeur(s)</p>
    <table>
      <thead><tr><th>Matricule</th><th>Nom et prénom</th><th>Matières</th><th>Contrat</th>
        <th class="c">H / sem.</th><th>Téléphone</th><th>E-mail</th></tr></thead>
      <tbody>${profs.map((p) => html`<tr>
        <td>${p.matricule}</td><td>${nomComplet(p)}</td><td>${p.matieres.map((m) => m.nom).join(', ')}</td>
        <td>${p.type_contrat === 'permanent' ? 'Permanent' : 'Vacataire'}</td><td class="c">${p.heures_hebdo}</td>
        <td>${p.telephone}</td><td>${p.email}</td>
      </tr>`)}</tbody>
    </table>
  `, { paysage: true });
}

export function ficheProfesseur(params, p) {
  const indispos = p.indisponibilites.map((cle) => {
    const [j, c] = cle.split('-').map(Number);
    return `${JOURS[j]} ${params.creneaux[c]?.debut}`;
  });
  return document_(`Fiche professeur - ${nomComplet(p)}`, html`
    ${enTete(params)}
    <h1>Fiche du professeur</h1>
    <p class="sous-titre">Matricule ${p.matricule}</p>
    <h2>Identité</h2>
    <table class="fiche">
      ${ligne('Nom et prénom', nomComplet(p))}${ligne('Date de naissance', dateLongue(p.date_naissance))}
      ${ligne('N° CIN', p.cin)}${ligne('Adresse', p.adresse)}${ligne('Téléphone', p.telephone)}${ligne('E-mail', p.email)}
    </table>
    <h2>Contrat</h2>
    <table class="fiche">
      ${ligne('Type', p.type_contrat === 'permanent' ? 'Permanent' : 'Vacataire')}
      ${ligne('Date d’embauche', dateLongue(p.date_embauche))}
      ${p.type_contrat === 'permanent'
    ? ligne('Salaire mensuel', argent(p.salaire_base, params.monnaie))
    : ligne('Taux horaire', argent(p.taux_horaire, params.monnaie))}
      ${ligne('Paiement', [p.mode_paiement, p.compte].filter(Boolean).join(' — '))}
    </table>
    <h2>Enseignement</h2>
    <table class="fiche">
      ${ligne('Matières', p.matieres.map((m) => m.nom).join(', '))}
      ${ligne('Heures par semaine', `${p.heures_hebdo} (maximum ${p.heures_max})`)}
      ${ligne('Indisponibilités', indispos.join(', ') || 'Aucune')}
    </table>
    ${signature(params, 'L’intéressé(e)')}
  `);
}
