import {createApi} from './server.ts';
import express from 'express';
import path from 'node:path';
const PORT = Number(process.env.PORT || 3000);
const app = createApi(false);
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(`Oficina Virtual de Arquitectura server listening on http://localhost:${PORT}`);
  });
