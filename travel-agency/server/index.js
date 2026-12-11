import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createChatRouter } from './chat.js';
import { getChatConfig } from './config.js';
import {
  applySecurityHeaders,
  buildContentSecurityPolicyHeader,
} from '../shared/security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const buildDir = path.join(projectRoot, 'build');
const indexHtml = path.join(buildDir, 'index.html');

const config = getChatConfig();
const csp = buildContentSecurityPolicyHeader(config.apiUrl);
const port = Number.parseInt(process.env.PORT || '3001', 10);
// Default to loopback so a local model proxy is not exposed to the LAN by
// accident. Set HOST=0.0.0.0 when deploying in a container or VM.
const host = process.env.HOST || '127.0.0.1';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);

app.use((req, res, next) => {
  applySecurityHeaders(res, csp);
  next();
});

app.use('/api/chat', createChatRouter({ config }));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

if (existsSync(indexHtml)) {
  app.use(express.static(buildDir, { index: false, maxAge: '1h' }));

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }

    return res.sendFile(indexHtml);
  });
} else {
  console.warn(
    `[server] No production build found at ${indexHtml}. Run "npm run build" first.`
  );

  app.use((req, res) => {
    res.status(503).type('text/plain').send(
      'The production build is missing. Run "npm run build" and restart the server.'
    );
  });
}

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  console.error('[server] request failed:', error?.message || error);
  return res.status(500).json({ error: 'Unexpected server error.' });
});

app.listen(port, host, () => {
  const displayHost = host === '0.0.0.0' || host === '::' ? 'localhost' : host;
  console.log(`[server] Travel Chill listening on http://${displayHost}:${port}`);
  console.log(
    `[server] Chat provider: ${config.providerLabel} (model: ${config.model || 'auto'})`
  );
  if (!config.configured) {
    console.warn('[server] Chat is not configured. Check your .env file.');
  }
});
