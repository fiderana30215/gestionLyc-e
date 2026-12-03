import { useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { Bouton } from './ui.jsx';

/** Réduit l'image avant enregistrement pour garder une base légère. */
async function reduire(fichier, cote, format) {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, cote / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext('2d').drawImage(image, 0, 0, toile.width, toile.height);
  return toile.toDataURL(format, 0.85);
}

export default function ChampImage({ label, valeur, onChange, cote = 360, format = 'image/jpeg' }) {
  const [erreur, setErreur] = useState('');
  async function choisir(e) {
    const fichier = e.target.files[0];
    e.target.value = '';
    if (!fichier) return;
    try {
      setErreur('');
      onChange(await reduire(fichier, cote, format));
    } catch {
      setErreur('Ce fichier n’est pas une image lisible.');
    }
  }
  return (
    <div className="champ-image">
      <div className="apercu">
        {valeur ? <img src={valeur} alt="" /> : <ImagePlus size={26} aria-hidden="true" />}
      </div>
      <div>
        <label className="bouton">
          {valeur ? `Changer ${label}` : `Ajouter ${label}`}
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={choisir} className="cache" />
        </label>
        {valeur && <Bouton variante="lien" onClick={() => onChange('')}>Retirer</Bouton>}
        {erreur && <p className="erreur">{erreur}</p>}
      </div>
    </div>
  );
}
