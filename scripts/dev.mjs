// Mode développement : serveur Vite avec rechargement à chaud, puis Electron.
import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import electron from 'electron';

const serveur = await createServer();
await serveur.listen();
const url = serveur.resolvedUrls.local[0];
console.log(`Interface servie sur ${url}`);

const processus = spawn(electron, ['.'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
});
processus.on('close', async (code) => {
  await serveur.close();
  process.exit(code ?? 0);
});
