import express from 'express';
import { getChatConfig, getPublicConfig, sanitizeMessages } from './config.js';

class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
  }
}

const isTimeoutError = (error) =>
  error?.name === 'TimeoutError' || error?.name === 'AbortError';

const authHeaders = (config) => ({
  Accept: 'application/json',
  ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
});

const createRateLimiter = (config) => {
  const buckets = new Map();

  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let bucket = buckets.get(key);

    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + config.rateLimitWindowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    if (bucket.count > config.rateLimitMax) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({
        error: 'Too many chat requests. Please wait a moment and try again.',
      });
    }

    // Keep the in-memory store from growing without bound on long-running servers.
    if (buckets.size > 5000) {
      for (const [bucketKey, value] of buckets) {
        if (now >= value.resetAt) {
          buckets.delete(bucketKey);
        }
      }
    }

    return next();
  };
};

const applyCors = (config) => (req, res, next) => {
  const origin = req.headers.origin;

  if (config.allowedOrigin && origin === config.allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  return next();
};

const extractReply = (data) => {
  const content = data?.choices?.[0]?.message?.content;

  if (typeof content === 'string') {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('')
      .trim();
  }

  return '';
};

const resolveModel = async (config, fetchImpl, cache) => {
  if (config.model) {
    return config.model;
  }

  if (cache.value) {
    return cache.value;
  }

  let response;

  try {
    response = await fetchImpl(`${config.baseUrl}/models`, {
      headers: authHeaders(config),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error) {
    if (isTimeoutError(error)) {
      throw new ProviderError(
        'The chat provider took too long to list its models. Check that it is running.',
        504
      );
    }

    throw new ProviderError(
      'Could not reach the chat provider. Check that it is running and CHAT_BASE_URL is correct.',
      502
    );
  }

  if (!response.ok) {
    throw new ProviderError(
      'The chat provider rejected the model list request. Check CHAT_API_KEY and CHAT_BASE_URL.',
      502
    );
  }

  const data = await response.json().catch(() => null);
  const model = data?.data?.[0]?.id || data?.models?.[0]?.name || '';

  if (!model) {
    throw new ProviderError(
      'No model is loaded in the chat provider. Load a model and try again.',
      503
    );
  }

  cache.value = model;
  return model;
};

const sendProviderError = (res, error) => {
  if (isTimeoutError(error)) {
    return res.status(504).json({
      error:
        'The chat provider took too long to respond. Try a smaller/faster model or raise CHAT_TIMEOUT_MS.',
    });
  }

  if (error instanceof ProviderError) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error('[chat] provider request failed:', error?.message || error);

  return res.status(502).json({
    error:
      'Could not reach the chat provider. Check that it is running and CHAT_BASE_URL is correct.',
  });
};

export function createChatRouter({
  config = getChatConfig(),
  fetchImpl = fetch,
} = {}) {
  const router = express.Router();
  const modelCache = { value: '' };

  router.use(express.json({ limit: '64kb' }));
  router.use(applyCors(config));

  router.get('/config', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getPublicConfig(config));
  });

  router.post('/', createRateLimiter(config), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const messages = sanitizeMessages(req.body?.messages);

    if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
      return res.status(400).json({
        error: 'Send at least one user message (maximum 4000 characters each).',
      });
    }

    if (!config.configured) {
      return res.status(503).json({
        error: 'Chat is not configured yet.',
        hint: config.requiresApiKey
          ? `Set CHAT_API_KEY for ${config.providerLabel} in .env, then restart the server.`
          : 'Set CHAT_PROVIDER and CHAT_BASE_URL in .env, then restart the server.',
      });
    }

    try {
      const model = await resolveModel(config, fetchImpl, modelCache);
      const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          ...authHeaders(config),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: config.systemPrompt },
            ...messages,
          ],
          temperature: config.temperature,
          max_tokens: config.maxTokens,
          stream: false,
        }),
        signal: AbortSignal.timeout(config.timeoutMs),
      });

      if (!response.ok) {
        console.error(
          `[chat] upstream ${config.providerLabel} responded with ${response.status}`
        );

        const message =
          response.status === 401 || response.status === 403
            ? 'The chat provider rejected the API key. Check CHAT_API_KEY.'
            : response.status === 404
              ? 'The configured model was not found. Check CHAT_MODEL.'
              : response.status === 429
                ? 'The chat provider is rate-limiting requests. Try again shortly.'
                : 'The chat provider returned an error. Check the server logs and your provider configuration.';

        return res
          .status(response.status === 429 ? 429 : 502)
          .json({ error: message });
      }

      const data = await response.json().catch(() => null);
      const reply = extractReply(data);

      if (!reply) {
        return res.status(502).json({
          error: 'The chat provider returned an empty response. Try a different model.',
        });
      }

      return res.json({
        reply,
        model,
        provider: config.providerLabel,
      });
    } catch (error) {
      return sendProviderError(res, error);
    }
  });

  // Body-parser errors (invalid JSON / payload too large) land here.
  router.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'The request is too large.' });
    }

    if (error instanceof SyntaxError) {
      return res.status(400).json({ error: 'The request body is not valid JSON.' });
    }

    console.error('[chat] request failed:', error?.message || error);
    return res.status(500).json({ error: 'Unexpected server error.' });
  });

  return router;
}

export { ProviderError };
