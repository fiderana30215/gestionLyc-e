import { Fragment } from 'react';
import { JOURS } from '../../electron/shared/constants.js';

/** Vrai quand une pause (récréation, déjeuner) sépare ce créneau du précédent. */
export const apresPause = (creneaux, i) => i > 0 && creneaux[i - 1].fin !== creneaux[i].debut;

/** Grille jours × créneaux utilisée par l'emploi du temps et les disponibilités. */
export default function GrilleSemaine({ params, cellule, classe = '' }) {
  const { jours, creneaux } = params;
  return (
    <table className={`semaine ${classe}`}>
      <thead>
        <tr>
          <th><span className="lecteur">Horaire</span></th>
          {jours.map((j) => <th key={j}>{JOURS[j]}</th>)}
        </tr>
      </thead>
      <tbody>
        {creneaux.map((c, i) => (
          <Fragment key={c.debut}>
            {apresPause(creneaux, i) && <tr className="pause"><td colSpan={jours.length + 1} /></tr>}
            <tr>
              <th scope="row">{c.debut}<br /><small>{c.fin}</small></th>
              {jours.map((j) => <Fragment key={j}>{cellule(j, i, params.fermes.includes(`${j}-${i}`))}</Fragment>)}
            </tr>
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
