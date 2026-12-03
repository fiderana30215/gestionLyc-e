import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Politique de sécurité appliquée à la version livrée : aucune ressource externe.
const csp = {
  name: 'csp-hors-ligne',
  apply: 'build',
  transformIndexHtml: () => [{
    tag: 'meta',
    attrs: {
      'http-equiv': 'Content-Security-Policy',
      content: "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'",
    },
    injectTo: 'head-prepend',
  }],
};

export default defineConfig({
  base: './',
  plugins: [react(), csp],
  server: { port: 5183, strictPort: true },
});
