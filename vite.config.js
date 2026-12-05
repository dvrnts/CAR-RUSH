import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { controlServerPlugin } from './server/vitePlugin.js';
import { loadCertificate } from './server/certs.js';

const root = path.dirname(fileURLToPath(import.meta.url));
// Com certificado em server/certs/ (npm run cert) o Vite serve em HTTPS; sem ele, em HTTP.
const https = loadCertificate() ?? undefined;

export default defineConfig({
  plugins: [controlServerPlugin()],
  // host: true deixa o celular alcançar o servidor pela rede local.
  server: { host: true, https },
  preview: { host: true, https },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(root, 'index.html'),
        controller: path.resolve(root, 'controller.html'),
      },
    },
  },
});
