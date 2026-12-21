import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const STATIC_DIR = path.join(
  __dirname,
  'farhangian2_mogtamah',
  'agentic-scheduling-blueprint',
  'standalone'
);

app.use(express.static(STATIC_DIR, { index: 'login.html' }));

app.get(['/', '/index.html'], (_req, res) => {
  res.sendFile(path.join(STATIC_DIR, 'login.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
