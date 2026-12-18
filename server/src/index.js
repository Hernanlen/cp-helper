// Servidor local: la API más el frontend compilado (si existe client/dist).
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import app from './app.js';

const PORT = Number(process.env.PORT ?? 3001);

// En producción el mismo servidor entrega el frontend compilado.
const dist = path.resolve(import.meta.dirname, '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`CP Helper API escuchando en http://localhost:${PORT}`);
});
