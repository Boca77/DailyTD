import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { board, memoryStore } from './src/server/board';

/** The friends board while developing; groups last until the server stops. */
const devBoard = (): Plugin => ({
  name: 'dev-board',
  configureServer(server) {
    const store = memoryStore();
    server.middlewares.use('/api/board', async (req, res) => {
      const parts: Buffer[] = [];
      for await (const p of req) parts.push(p as Buffer);
      const body = Buffer.concat(parts).toString();
      const out = await board(new Request(`http://localhost/api/board${(req.url ?? '').replace(/^\//, '')}`, { method: req.method, ...(req.method === 'POST' ? { body } : {}) }), store);
      res.statusCode = out.status;
      out.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(await out.text());
    });
  },
});

/** Pictures in shared links need a full address. Netlify gives the site's own in URL. */
const siteAddress = (): Plugin => ({
  name: 'site-address',
  transformIndexHtml: (html) => html.replaceAll('%SITE%', process.env.URL ? process.env.URL.replace(/\/$/, '') + '/' : './'),
});

export default defineConfig({ plugins: [react(), devBoard(), siteAddress()], base: './' });
