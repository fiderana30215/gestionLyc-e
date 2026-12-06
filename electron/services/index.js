import { services as parametres } from './parametres.js';
import { services as scolarite } from './scolarite.js';
import { services as finances } from './finances.js';
import { services as planning } from './planning.js';
import { services as tableau } from './tableau.js';
import { services as demo } from './demo.js';
import { services as securite } from './securite.js';
import { services as notes } from './notes.js';

const registreServices = new Map(Object.entries({
  ...parametres, ...scolarite, ...finances, ...planning, ...tableau, ...demo, ...securite, ...notes,
}));

export function appeler(db, nom, params = {}) {
  const service = registreServices.get(nom);
  if (!service) throw new Error(`Action inconnue : ${nom}`);
  return service(db, params);
}
