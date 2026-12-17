import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { APP_NAME, APP_VERSION, AppError } from './constants.js';
import { RecipeLookupError, RecipeService } from './recipe-service.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function securityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; '),
  };
}

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.writableEnded) return;
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    ...securityHeaders(),
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.byteLength,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJson(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
    if (!contentType.startsWith('application/json')) {
      req.resume();
      reject(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', '请求需要以 application/json 格式提交。'));
      return;
    }
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > maxBytes) {
      req.resume();
      reject(new AppError(413, 'PAYLOAD_TOO_LARGE', '提交的内容太大了，请精简后再试。'));
      return;
    }
    const chunks = [];
    let total = 0;
    let finished = false;
    req.on('data', (chunk) => {
      if (finished) return;
      total += chunk.length;
      if (total > maxBytes) {
        finished = true;
        reject(new AppError(413, 'PAYLOAD_TOO_LARGE', '提交的内容太大了，请精简后再试。'));
        // 不清空请求体，安全地释放连接。
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (finished) return;
      finished = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) { resolve({}); return; }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new AppError(400, 'INVALID_JSON', '请求内容需要是一个 JSON 对象。'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new AppError(400, 'INVALID_JSON', '请求内容不是合法的 JSON。'));
      }
    });
    req.on('error', () => {
      if (finished) return;
      finished = true;
      reject(new AppError(400, 'REQUEST_ABORTED', '请求被中断了，请重试。'));
    });
  });
}

function routeId(raw) {
  let value;
  try { value = decodeURIComponent(raw); } catch { throw new AppError(400, 'INVALID_ID', '菜品编号格式不正确。'); }
  if (!value || value.length > 120 || /[\u0000-\u001f/\\]/.test(value)) {
    throw new AppError(400, 'INVALID_ID', '菜品编号格式不正确。');
  }
  return value;
}

/**
 * 创建 HTTP 应用。server.js 负责加载持久化数据并监听端口；测试可直接注入 store 与 fake fetch。
 */
export function createApp({
  store,
  publicDir,
  fetchImpl = globalThis.fetch,
  webOptions = {},
  aiOptions = {},
  logger = console,
  maxBodyBytes = 64 * 1024,
  recipeService = null,
  publicDemo = false,
}) {
  if (!store) throw new Error('createApp 需要一个已初始化的 MenuStore。');
  if (!publicDir) throw new Error('createApp 需要 publicDir。');
  const resolvedPublic = path.resolve(publicDir);
  const service = recipeService ?? new RecipeService({ store, fetchImpl, webOptions, aiOptions, logger });

  async function handleApi(req, res, url) {
    const { pathname } = url;
    const method = req.method;
    // 服务跨过午夜或用户隔天再打开页面时，先把昨天的菜单记入历史并生成新的一天。
    if (store.ensureDaily()) await store.commit();
    const only = (allowed) => {
      if (!allowed.includes(method)) throw Object.assign(new AppError(405, 'METHOD_NOT_ALLOWED', '该接口不支持这种请求方式。'), { headers: { Allow: allowed.join(', ') } });
    };

    if (pathname === '/api/health') {
      only(['GET']);
      const state = store.getPublicState();
      sendJson(res, 200, { ok: true, app: APP_NAME, version: APP_VERSION, today: state.today, aiReady: state.settings.ai.ready, ...(publicDemo ? { publicDemo: true } : {}) });
      return;
    }
    if (pathname === '/api/state') {
      only(['GET']);
      sendJson(res, 200, { state: store.getPublicState() });
      return;
    }
    if (pathname === '/api/dishes') {
      only(['POST']);
      const body = await readJson(req, maxBodyBytes);
      const dish = await store.addDish(body);
      sendJson(res, 201, { state: store.getPublicState(), dish });
      return;
    }
    const recipeMatch = pathname.match(/^\/api\/dishes\/([^/]+)\/recipe$/);
    if (recipeMatch) {
      only(['POST']);
      const id = routeId(recipeMatch[1]);
      const body = await readJson(req, maxBodyBytes);
      const strategy = typeof body.strategy === 'string' ? body.strategy : 'auto';
      if (strategy === 'manual') {
        const dish = await store.setRecipe(id, body.recipe);
        sendJson(res, 200, { state: store.getPublicState(), dish, via: 'manual' });
        return;
      }
      const result = await service.lookup(id, { strategy });
      sendJson(res, 200, {
        state: result.state,
        dish: result.state.dishes.find((item) => item.id === id) ?? result.dish,
        via: result.via,
      });
      return;
    }
    const dishMatch = pathname.match(/^\/api\/dishes\/([^/]+)$/);
    if (dishMatch) {
      only(['PATCH', 'DELETE']);
      const id = routeId(dishMatch[1]);
      if (method === 'DELETE') {
        const removed = await store.deleteDish(id);
        sendJson(res, 200, { state: store.getPublicState(), removed });
        return;
      }
      const body = await readJson(req, maxBodyBytes);
      const dish = await store.updateDish(id, body);
      sendJson(res, 200, { state: store.getPublicState(), dish });
      return;
    }
    if (pathname === '/api/daily/refresh') {
      only(['POST']);
      await readJson(req, maxBodyBytes);
      const state = await store.refreshDaily();
      sendJson(res, 200, { state });
      return;
    }
    if (pathname === '/api/settings') {
      only(['PUT']);
      const body = await readJson(req, maxBodyBytes);
      // 公网体验站禁止改写 AI 接口地址或 Key：避免共享实例被用来向任意地址发起请求，也避免泄露任何本地配置。
      if (publicDemo && Object.prototype.hasOwnProperty.call(body, 'ai')) {
        throw new AppError(403, 'PUBLIC_DEMO_AI_LOCKED', '公开体验版不支持修改 AI 设置，请在下载到本机后配置。');
      }
      const state = await store.updateSettings(body);
      sendJson(res, 200, { state });
      return;
    }
    if (pathname === '/api/demo/load') {
      only(['POST']);
      await readJson(req, maxBodyBytes);
      const { added, state } = await store.loadDemo();
      sendJson(res, 200, { state, added });
      return;
    }
    throw new AppError(404, 'API_NOT_FOUND', '没有这个接口。');
  }

  async function serveStatic(req, res, url) {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Allow', 'GET, HEAD');
      sendJson(res, 405, { error: { code: 'METHOD_NOT_ALLOWED', message: '该资源只支持读取。' } });
      return;
    }
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch {
      sendJson(res, 400, { error: { code: 'INVALID_PATH', message: '访问路径格式不正确。' } });
      return;
    }
    if (pathname === '/') pathname = '/index.html';
    if (pathname.includes('\0') || pathname.includes('\\')) {
      sendJson(res, 404, { error: { code: 'NOT_FOUND', message: '没有找到这个页面。' } });
      return;
    }
    const filePath = path.resolve(resolvedPublic, `.${pathname}`);
    if (filePath !== resolvedPublic && !filePath.startsWith(resolvedPublic + path.sep)) {
      sendJson(res, 404, { error: { code: 'NOT_FOUND', message: '没有找到这个页面。' } });
      return;
    }
    if (pathname.endsWith('/') || path.basename(filePath).startsWith('.')) {
      sendJson(res, 404, { error: { code: 'NOT_FOUND', message: '没有找到这个页面。' } });
      return;
    }
    let data;
    try {
      const stat = await fs.stat(filePath);
      if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw Object.assign(new Error('not a servable file'), { code: 'ENOENT' });
      data = await fs.readFile(filePath);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        sendJson(res, 404, { error: { code: 'NOT_FOUND', message: '没有找到这个页面。' } });
        return;
      }
      throw error;
    }
    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
    const headers = {
      ...securityHeaders(),
      'Content-Type': contentType,
      'Content-Length': data.byteLength,
      'Cache-Control': 'no-cache',
    };
    if (contentType.startsWith('text/html')) headers['Content-Language'] = 'zh-CN';
    res.writeHead(200, headers);
    if (req.method === 'HEAD') res.end(); else res.end(data);
  }

  async function handler(req, res) {
    try {
      let url;
      try { url = new URL(req.url ?? '/', 'http://127.0.0.1'); } catch { throw new AppError(400, 'INVALID_URL', '请求地址格式不正确。'); }
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
      } else {
        await serveStatic(req, res, url);
      }
    } catch (error) {
      if (res.writableEnded || res.headersSent) {
        res.destroy?.();
        return;
      }
      if (error instanceof AppError || error instanceof RecipeLookupError) {
        const extra = error.headers ?? {};
        sendJson(res, error.status ?? 400, {
          error: { code: error.code ?? 'REQUEST_FAILED', message: error.message },
          ...(Array.isArray(error.attempts) && error.attempts.length ? { attempts: error.attempts } : {}),
        }, extra);
        return;
      }
      logger.error?.('[server] 未处理的错误：', error?.stack ?? String(error));
      sendJson(res, 500, { error: { code: 'INTERNAL_ERROR', message: '服务器开了个小差，请稍后再试。' } });
    }
  }

  const server = http.createServer(handler);
  server.requestTimeout = 60_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  return { server, handler, recipeService: service };
}
