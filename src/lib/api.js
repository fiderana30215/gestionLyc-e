export async function api(nom, params) {
  if (!window.gestion) {
    throw new Error('Ouvrez l’application avec « npm run dev » : le navigateur seul n’a pas accès aux données.');
  }
  const reponse = await window.gestion.appeler(nom, params);
  if (!reponse.ok) throw new Error(reponse.error);
  return reponse.data;
}
