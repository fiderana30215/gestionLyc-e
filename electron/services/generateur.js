// Générateur d'emploi du temps (fonction pure, sans accès à la base).
//
// Contraintes strictes : une classe et un professeur n'ont qu'un cours à la fois,
// les indisponibilités et les créneaux fermés sont respectés, et une matière ne
// dépasse pas 2 h par jour dans une classe.
// Préférences : répartir les matières dans la semaine, éviter les trous, grouper
// les 2 h d'une même journée.
//
// Méthode : placement des cours les plus contraints d'abord ; quand un cours n'a
// plus de place, il déloge le cours le moins gênant qui sera replacé ensuite.
// Plusieurs essais sont faits et le meilleur est conservé.

export const MAX_PAR_JOUR = 2;

function aleatoire(graine) {
  let etat = graine >>> 0 || 1;
  return () => {
    etat ^= etat << 13;
    etat ^= etat >>> 17;
    etat ^= etat << 5;
    return (etat >>> 0) / 4294967296;
  };
}

/** Choisit un professeur pour les lignes qui n'en ont pas, en équilibrant les charges. */
export function affecterProfesseurs(lignes, professeurs, nombreCreneaux) {
  const parId = new Map(professeurs.map((p) => [p.id, p]));
  const charge = new Map(professeurs.map((p) => [p.id, 0]));
  const capacite = (p) => Math.min(p.heures_max, nombreCreneaux - p.indisponibles.size);
  const resultat = lignes.map((l) => ({ ...l, professeur_id: parId.has(l.professeur_id) ? l.professeur_id : null }));
  for (const l of resultat) {
    if (l.professeur_id) charge.set(l.professeur_id, charge.get(l.professeur_id) + l.heures);
  }
  const candidats = (l) => professeurs.filter((p) => p.matieres.has(l.matiere_id));
  const aAffecter = resultat
    .filter((l) => !l.professeur_id)
    .sort((a, b) => candidats(a).length - candidats(b).length || b.heures - a.heures);
  for (const l of aAffecter) {
    const choix = candidats(l)
      .filter((p) => charge.get(p.id) + l.heures <= capacite(p))
      .sort((a, b) => charge.get(a.id) / capacite(a) - charge.get(b.id) / capacite(b))[0];
    if (choix) {
      l.professeur_id = choix.id;
      charge.set(choix.id, charge.get(choix.id) + l.heures);
    } else {
      l.motif = candidats(l).length
        ? 'Les professeurs de cette matière ont atteint leur maximum d’heures'
        : 'Aucun professeur actif n’enseigne cette matière';
    }
  }
  return resultat;
}

function unEssai({ cours, creneaux, indispos, fixes, hasard, limiteDelogements }) {
  const grilleClasse = new Map(); // « classe|jour|creneau » -> cours
  const grilleProf = new Map(); // « prof|jour|creneau » -> cours
  const parJour = new Map(); // « classe|matiere|jour » -> Set de créneaux
  const chargeJour = new Map(); // « classe|jour » -> nombre de cours
  const delogements = new Map();

  const ajouter = (map, cle, n) => map.set(cle, (map.get(cle) ?? 0) + n);

  function poser(c, s) {
    c.place = s;
    grilleClasse.set(`${c.classe_id}|${s.cle}`, c);
    if (c.professeur_id) grilleProf.set(`${c.professeur_id}|${s.cle}`, c);
    const cle = `${c.classe_id}|${c.matiere_id}|${s.jour}`;
    if (!parJour.has(cle)) parJour.set(cle, new Set());
    parJour.get(cle).add(s.creneau);
    ajouter(chargeJour, `${c.classe_id}|${s.jour}`, 1);
  }

  function retirer(c) {
    const s = c.place;
    grilleClasse.delete(`${c.classe_id}|${s.cle}`);
    if (c.professeur_id) grilleProf.delete(`${c.professeur_id}|${s.cle}`);
    parJour.get(`${c.classe_id}|${c.matiere_id}|${s.jour}`).delete(s.creneau);
    ajouter(chargeJour, `${c.classe_id}|${s.jour}`, -1);
    c.place = null;
  }

  for (const f of fixes) {
    const s = creneaux.find((x) => x.jour === f.jour && x.creneau === f.creneau);
    if (s) poser({ ...f, fixe: true }, s);
  }

  /** Cours qu'il faudrait retirer pour poser `c` en `s`, ou null si c'est interdit. */
  function genants(c, s) {
    if (c.professeur_id && indispos.get(c.professeur_id)?.has(`${s.jour}-${s.creneau}`)) return null;
    const liste = new Set();
    const a = grilleClasse.get(`${c.classe_id}|${s.cle}`);
    if (a) liste.add(a);
    const b = c.professeur_id && grilleProf.get(`${c.professeur_id}|${s.cle}`);
    if (b) liste.add(b);
    const memeJour = parJour.get(`${c.classe_id}|${c.matiere_id}|${s.jour}`);
    if (memeJour && memeJour.size >= c.maxParJour && !(a && a.matiere_id === c.matiere_id)) return null;
    for (const x of liste) if (x.fixe) return null;
    return [...liste];
  }

  function cout(c, s) {
    const memeJour = parJour.get(`${c.classe_id}|${c.matiere_id}|${s.jour}`);
    let total = 0;
    if (memeJour?.size) {
      const colle = [...memeJour].some((x) => Math.abs(x - s.creneau) === 1);
      total += colle ? 6 : 18;
    }
    total += (chargeJour.get(`${c.classe_id}|${s.jour}`) ?? 0) * 3; // équilibre des journées
    total += s.rang * 1.5; // cours tôt dans la journée, donc moins de trous
    if (c.professeur_id) {
      const voisin = grilleProf.has(`${c.professeur_id}|${s.jour}|${s.creneau - 1}`)
        || grilleProf.has(`${c.professeur_id}|${s.jour}|${s.creneau + 1}`);
      if (voisin) total -= 2;
    }
    return total + hasard() * 4;
  }

  const file = [...cours]
    .map((c) => ({ c, ordre: c.difficulte + hasard() * 2 }))
    .sort((a, b) => a.ordre - b.ordre)
    .map((x) => x.c);
  const echecs = [];
  let reste = limiteDelogements;

  while (file.length) {
    const c = file.pop(); // les plus difficiles sont en fin de liste
    let meilleur = null;
    let secours = null;
    for (const s of creneaux) {
      const liste = genants(c, s);
      if (liste === null) continue;
      if (!liste.length) {
        const valeur = cout(c, s);
        if (!meilleur || valeur < meilleur.valeur) meilleur = { s, valeur };
      } else {
        const valeur = liste.reduce((t, x) => t + 10 + (delogements.get(x.uid) ?? 0) * 8, 0) + hasard() * 12;
        if (!secours || valeur < secours.valeur) secours = { s, liste, valeur };
      }
    }
    if (meilleur) {
      poser(c, meilleur.s);
    } else if (secours && reste > 0) {
      reste -= 1;
      for (const x of secours.liste) {
        retirer(x);
        delogements.set(x.uid, (delogements.get(x.uid) ?? 0) + 1);
        file.unshift(x);
        // Le cours délogé repasse en priorité une fois sur deux, pour éviter les boucles.
        if (hasard() < 0.5) file.push(file.shift());
      }
      poser(c, secours.s);
    } else {
      echecs.push(c);
    }
  }

  const places = [...grilleClasse.values()];
  return { places, echecs, score: echecs.length * 100000 + penalite(places) };
}

/** Qualité d'un emploi du temps : trous des classes et matières regroupées sur un même jour. */
function penalite(places) {
  const journees = new Map();
  const matieres = new Map();
  for (const c of places) {
    const cle = `${c.classe_id}|${c.place.jour}`;
    if (!journees.has(cle)) journees.set(cle, []);
    journees.get(cle).push(c.place.rang);
    const m = `${c.classe_id}|${c.matiere_id}|${c.place.jour}`;
    matieres.set(m, [...(matieres.get(m) ?? []), c.place.creneau]);
  }
  let total = 0;
  for (const rangs of journees.values()) {
    total += (Math.max(...rangs) - Math.min(...rangs) + 1 - rangs.length) * 5;
    total += rangs.length ** 2;
  }
  for (const heures of matieres.values()) {
    if (heures.length > 1) total += Math.max(...heures) - Math.min(...heures) > 1 ? 12 : 3;
  }
  return total;
}

/**
 * @param jours      indices des jours ouvrés
 * @param nombre     nombre de créneaux par jour
 * @param fermes     Set de « jour-creneau » sans cours
 * @param lignes     [{ classe_id, matiere_id, heures, professeur_id }]
 * @param professeurs [{ id, heures_max, matieres:Set, indisponibles:Set }]
 * @param verrouilles [{ classe_id, matiere_id, professeur_id, jour, creneau }]
 */
export function genererEmploiDuTemps({
  jours, nombre, fermes = new Set(), lignes, professeurs, verrouilles = [],
  essais = 40, graine = 1, dureeMax = 6000,
}) {
  const creneaux = [];
  for (const jour of jours) {
    let rang = 0;
    for (let creneau = 0; creneau < nombre; creneau += 1) {
      if (fermes.has(`${jour}-${creneau}`)) continue;
      creneaux.push({ jour, creneau, rang, cle: `${jour}|${creneau}` });
      rang += 1;
    }
  }
  const fixes = verrouilles.map((v) => ({ ...v, uid: `f${v.classe_id}-${v.jour}-${v.creneau}`, maxParJour: MAX_PAR_JOUR }));

  // Les professeurs des cours verrouillés restent associés à leur matière.
  const imposes = lignes.map((l) => {
    if (l.professeur_id) return l;
    const v = verrouilles.find((x) => x.classe_id === l.classe_id && x.matiere_id === l.matiere_id && x.professeur_id);
    return v ? { ...l, professeur_id: v.professeur_id } : l;
  });
  const affectees = affecterProfesseurs(imposes, professeurs, creneaux.length);
  const indispos = new Map(professeurs.map((p) => [p.id, p.indisponibles]));

  const chargeProf = new Map();
  const chargeClasse = new Map();
  for (const l of affectees) {
    chargeClasse.set(l.classe_id, (chargeClasse.get(l.classe_id) ?? 0) + l.heures);
    if (l.professeur_id) chargeProf.set(l.professeur_id, (chargeProf.get(l.professeur_id) ?? 0) + l.heures);
  }

  const cours = [];
  const nonPlacables = [];
  for (const l of affectees) {
    const deja = verrouilles.filter((v) => v.classe_id === l.classe_id && v.matiere_id === l.matiere_id).length;
    const aPlacer = Math.max(l.heures - deja, 0);
    if (!l.professeur_id) {
      if (aPlacer) nonPlacables.push({ classe_id: l.classe_id, matiere_id: l.matiere_id, heures: aPlacer, motif: l.motif });
      continue;
    }
    const libres = creneaux.length - (indispos.get(l.professeur_id)?.size ?? 0);
    const difficulte = (chargeProf.get(l.professeur_id) / Math.max(libres, 1)) * 100
      + (chargeClasse.get(l.classe_id) / Math.max(creneaux.length, 1)) * 40 + l.heures;
    for (let i = 0; i < aPlacer; i += 1) {
      cours.push({
        uid: `${l.classe_id}-${l.matiere_id}-${i}`,
        classe_id: l.classe_id,
        matiere_id: l.matiere_id,
        professeur_id: l.professeur_id,
        // Au-delà de 2 h × nombre de jours, la limite quotidienne est relevée.
        maxParJour: Math.max(MAX_PAR_JOUR, Math.ceil(l.heures / jours.length)),
        difficulte,
      });
    }
  }

  const hasard = aleatoire(graine);
  const depart = Date.now();
  let meilleur = null;
  for (let essai = 0; essai < essais; essai += 1) {
    const resultat = unEssai({
      cours: cours.map((c) => ({ ...c })),
      creneaux,
      indispos,
      fixes,
      hasard,
      limiteDelogements: cours.length * 12 + 50,
    });
    if (!meilleur || resultat.score < meilleur.score) meilleur = resultat;
    if (Date.now() - depart > dureeMax) break;
  }

  const restants = new Map();
  for (const c of meilleur?.echecs ?? []) {
    const cle = `${c.classe_id}|${c.matiere_id}`;
    const entree = restants.get(cle)
      ?? { classe_id: c.classe_id, matiere_id: c.matiere_id, heures: 0, motif: 'Pas de créneau commun libre pour la classe et le professeur' };
    entree.heures += 1;
    restants.set(cle, entree);
  }

  return {
    seances: (meilleur?.places ?? []).map((c) => ({
      classe_id: c.classe_id,
      matiere_id: c.matiere_id,
      professeur_id: c.professeur_id,
      jour: c.place.jour,
      creneau: c.place.creneau,
      verrouille: c.fixe ? 1 : 0,
    })),
    nonPlaces: [...nonPlacables, ...restants.values()],
    demandes: lignes.reduce((t, l) => t + l.heures, 0),
  };
}
