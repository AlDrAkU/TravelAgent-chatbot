import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import express from 'express';
import { createChatRouter } from './server/chat.js';
import { getChatConfig } from './server/config.js';
import { buildContentSecurityPolicy } from './shared/security.js';

const cspPlugin = (content) => ({
  name: 'inject-content-security-policy',
  apply: 'build',
  transformIndexHtml(html) {
    return {
      html,
      tags: [
        {
          tag: 'meta',
          attrs: {
            'http-equiv': 'Content-Security-Policy',
            content,
          },
          injectTo: 'head-prepend',
        },
      ],
    };
  },
});

// Mount the same chat API used in production so `npm start` is enough for
// local development (no second process to manage).
const chatApiPlugin = (env) => ({
  name: 'chat-api',
  configureServer(server) {
    // Express response helpers (res.json/res.status) are installed by an
    // Express app, not by a bare Router, so wrap the router in an app before
    // handing it to Vite's Connect middleware stack.
    const api = express();
    api.disable('x-powered-by');
    api.use(
      '/api/chat',
      createChatRouter({
        // `loadEnv` reads .env for dev; real environment variables win.
        config: getChatConfig({ ...env, ...process.env }),
      })
    );
    api.use('/api', (req, res) => {
      res.status(404).json({ error: 'API endpoint not found.' });
    });
    server.middlewares.use(api);
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiUrl = env.VITE_CHAT_API_URL || '/api/chat';
  const csp = buildContentSecurityPolicy(apiUrl);

  return {
    plugins: [react(), cspPlugin(csp), chatApiPlugin(env)],
    // CRA allowed JSX inside .js files. Vite's default loader treats .js as
    // plain JavaScript, so opt the source directory into the jsx loader.
    esbuild: {
      loader: 'jsx',
      include: /src[\\/].*\.js$/,
      exclude: [],
    },
    optimizeDeps: {
      esbuildOptions: {
        loader: { '.js': 'jsx' },
      },
    },
    server: {
      port: 3000,
    },
    build: {
      outDir: 'build',
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/setupTests.js',
      css: true,
    },
  };
});
