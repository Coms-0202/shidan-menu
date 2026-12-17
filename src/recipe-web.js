import { findBuiltinRecipe, normalizeDishName } from './recipes.js';

export class WebLookupError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'WebLookupError';
    this.code = code;
  }
}

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…',
  mdash: '—', ndash: '–', middot: '·', times: '×', divide: '÷', deg: '°',
};

export function decodeHtml(input) {
  return String(input ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === '#') {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        try { return String.fromCodePoint(code); } catch { return whole; }
      }
      return whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/** 把网页片段转成干净的纯文本，顺带解开被二次转义的标签。 */
export function stripTags(html) {
  let text = String(html ?? '');
  for (let i = 0; i < 3; i += 1) {
    const next = decodeHtml(text);
    if (next === text) break;
    text = next;
  }
  text = text
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6]|tr|section|article)\s*>/gi, '\n')
    // 行内加粗/斜体等只影响样式，不应该把中文词语切开。
    .replace(/<\/?(?:a|b|strong|i|em|u|s|small|mark|font)\b[^>]*>/gi, '')
    .replace(/<[^>]*>/g, ' ');
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function oneLine(value) {
  return stripTags(value).replace(/\s+/g, ' ').trim();
}

function xmlField(block, tag) {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  if (!match) return '';
  let value = match[1].trim();
  const cdata = value.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
  if (cdata) value = cdata[1];
  const withoutTags = value
    .replace(/<\s*(?:br|\/p|\/div|\/li|\/h[1-6])\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '');
  return decodeHtml(withoutTags).replace(/\s+/g, ' ').trim();
}

/** 解析 Bing 的 RSS 搜索结果；只返回 http(s) 链接。 */
export function parseBingRss(xml, limit = 6) {
  const results = [];
  const items = String(xml ?? '').match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) ?? [];
  for (const item of items) {
    const url = unwrapBingUrl(xmlField(item, 'link'));
    const title = xmlField(item, 'title');
    if (!title || !isSafePublicUrl(url)) continue;
    results.push({ title, url, description: xmlField(item, 'description') });
    if (results.length >= limit) break;
  }
  return results;
}

/** Bing RSS 偶尔返回 /ck/a 跳转链接，u=a1 后是 base64url 编码的目标地址。 */
export function unwrapBingUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (/(^|\.)bing\.com$/i.test(url.hostname) && url.pathname.startsWith('/ck/')) {
      const encoded = url.searchParams.get('u');
      if (encoded && encoded.startsWith('a1')) {
        const decoded = Buffer.from(encoded.slice(2).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
        const inner = new URL(decoded);
        if (inner.protocol === 'http:' || inner.protocol === 'https:') return inner.href;
      }
    }
    return url.href;
  } catch {
    return '';
  }
}

/** 只抓取公网 HTTP(S) 页面，避免搜索结果把我们引到本机或局域网地址。 */
export function isSafePublicUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
    if (host.includes(':')) {
      if (host === '::1' || host === '::' || host === '0:0:0:0:0:0:0:1' || host === '0:0:0:0:0:0:0:0') return false;
      if (/^(fe80|fc|fd)/i.test(host)) return false;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
      const [a, b] = ipv4.slice(1).map(Number);
      if (ipv4.slice(1).some((part) => Number(part) > 255)) return false;
      if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
      if (a === 100 && b >= 64 && b <= 127) return false;
      if (a === 169 && b === 254) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 192 && b === 168) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function parseIsoDuration(value) {
  const match = String(value ?? '').match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (!match) return null;
  const minutes = (Number(match[1] ?? 0) * 1440) + (Number(match[2] ?? 0) * 60) + Number(match[3] ?? 0) + Number(match[4] ?? 0) / 60;
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return Math.min(1440, Math.max(1, Math.round(minutes)));
}

function flattenInstructions(value, output = [], depth = 0) {
  if (depth > 8 || value == null) return output;
  if (typeof value === 'string') {
    const clean = stripTags(value);
    for (const line of clean.split(/\n+/).map((part) => part.trim()).filter(Boolean)) {
      // 有的站点把整段步骤挤在一行里，用句末标点拆开；编号由后面统一清理。
      const pieces = line.length > 180 ? line.split(/(?<=[。！？!?；;])\s*/) : [line];
      for (const piece of pieces) if (piece.trim()) output.push(piece.trim());
    }
    return output;
  }
  if (Array.isArray(value)) {
    for (const item of value) flattenInstructions(item, output, depth + 1);
    return output;
  }
  if (typeof value === 'object') {
    if (value.itemListElement) flattenInstructions(value.itemListElement, output, depth + 1);
    const text = value.text ?? value.name;
    if (text && !value.itemListElement) flattenInstructions(text, output, depth + 1);
  }
  return output;
}

function findRecipeNodes(node, output = [], depth = 0) {
  if (depth > 12 || node == null || typeof node !== 'object') return output;
  if (Array.isArray(node)) {
    for (const item of node) findRecipeNodes(item, output, depth + 1);
    return output;
  }
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
  if (types.some((type) => typeof type === 'string' && type.toLowerCase() === 'recipe')) output.push(node);
  for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage', 'hasPart', 'itemListElement']) {
    if (node[key]) findRecipeNodes(node[key], output, depth + 1);
  }
  return output;
}

function normalizeInstructions(recipeInput) {
  const list = flattenInstructions(recipeInput)
    .map((step) => oneLine(step).replace(/^\s*(?:步骤\s*)?\d+\s*[.、:：)）]\s*/, '').trim())
    .filter((step) => step.length > 0)
    .map((step) => step.slice(0, 800));
  return [...new Set(list)].slice(0, 80);
}

function normalizeIngredients(recipeInput) {
  if (typeof recipeInput === 'string') return normalizeIngredients([recipeInput]);
  if (!Array.isArray(recipeInput)) return [];
  return recipeInput
    .map((item) => {
      const text = oneLine(typeof item === 'string' ? item : item?.text ?? item?.name ?? '');
      return text ? { name: text, amount: '' } : null;
    })
    .filter(Boolean)
    .slice(0, 80);
}

function parseEmbeddedRecipeJson(text) {
  const raw = String(text ?? '').trim().replace(/^<!--/, '').replace(/-->$/, '').replace(/;\s*$/, '');
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { /* 有的站点把 JSON 直接包在普通 script 里 */ }
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
}

function schemaNodesFromHtml(html, includeInline = false) {
  const nodes = [];
  const regex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const match of String(html ?? '').matchAll(regex)) {
    const attrs = match[1];
    const text = match[2];
    const isLd = /\btype\s*=\s*["']application\/ld\+json["']/i.test(attrs);
    if (!isLd) {
      if (!includeInline || /\bsrc\s*=/i.test(attrs)) continue;
      // 豆果等站点把 schema.org Recipe 直接放进普通 <script>，不带 ld+json 标记。
      if (!/"@type"\s*:\s*"Recipe"/.test(text)) continue;
    }
    const parsed = parseEmbeddedRecipeJson(text);
    if (parsed) for (const node of findRecipeNodes(parsed)) nodes.push(node);
  }
  return nodes;
}

function recipeFromSchemaNode(node, html) {
  const name = oneLine(node.name ?? '');
  let ingredients = normalizeIngredients(node.recipeIngredient ?? node.ingredients ?? []);
  if (!ingredients.length && html) {
    // 部分站点把食材写在 itemprop 属性里，作为 JSON-LD 缺失的补位。
    ingredients = extractMicrodataIngredients(String(html));
  }
  const steps = normalizeInstructions(node.recipeInstructions ?? node.recipeInstruction ?? []);
  if (!name || !ingredients.length || !steps.length) return null;
  return {
    name: name.slice(0, 120),
    summary: oneLine(node.description ?? '').slice(0, 300),
    timeMin: parseIsoDuration(node.totalTime ?? node.cookTime ?? node.prepTime),
    difficulty: '适中',
    ingredients,
    steps,
    tips: [],
  };
}

/** 从 JSON-LD（多数菜谱站使用的 schema.org Recipe）提取菜谱。 */
export function extractJsonLdRecipes(html) {
  const recipes = [];
  for (const node of schemaNodesFromHtml(html, false)) {
    const recipe = recipeFromSchemaNode(node, html);
    if (recipe) recipes.push(recipe);
  }
  return recipes;
}

/** 提取内嵌在普通 script 里的 Recipe 对象（豆果的食材就藏在这里）。 */
function extractEmbeddedSchemaRecipes(html) {
  const recipes = [];
  for (const node of schemaNodesFromHtml(html, true)) {
    const name = oneLine(node.name ?? '');
    const ingredients = normalizeIngredients(node.recipeIngredient ?? node.ingredients ?? []);
    if (!name || !ingredients.length) continue;
    recipes.push({
      name: name.slice(0, 120),
      summary: oneLine(node.description ?? '').slice(0, 300),
      timeMin: parseIsoDuration(node.totalTime ?? node.cookTime ?? node.prepTime),
      difficulty: '适中',
      ingredients,
      steps: normalizeInstructions(node.recipeInstructions ?? node.recipeInstruction ?? []),
      tips: [],
    });
  }
  return recipes;
}

function extractMicrodataIngredients(html) {
  const output = [];
  const regex = /itemprop\s*=\s*["']recipeIngredient["'][^>]*>([\s\S]*?)<\/(?:span|li|p|div|td)\s*>/gi;
  for (const match of html.matchAll(regex)) {
    const text = oneLine(match[1]);
    if (text && text.length <= 100) output.push({ name: text, amount: '' });
    if (output.length >= 80) break;
  }
  return output;
}

/** 针对美食天下（home.meishichina.com）现有页面的专用解析。 */
export function extractMeishichina(html) {
  const source = String(html ?? '');
  const titleMatch = source.match(/<h1\b[^>]*class\s*=\s*["'][^"']*\btitle\b[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)
    ?? source.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const name = titleMatch ? oneLine(titleMatch[1]).replace(/的做法.*$/, '').trim() : '';
  const ingredients = [];
  const fieldset = source.match(/<fieldset\b[^>]*class\s*=\s*["'][^"']*\bparticulars\b[^"']*["'][^>]*>([\s\S]*?)<\/fieldset>/i);
  if (fieldset) {
    const groupLabels = new Set(['主料', '辅料', '配料', '调料', '食材', '食材明细', '佐料', '调味料', '用料', '材料']);
    const regex = /<span\b[^>]*class\s*=\s*["'][^"']*category_s1[^"']*["'][^>]*>([\s\S]*?)<\/span>\s*<span\b[^>]*class\s*=\s*["'][^"']*category_s2[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi;
    for (const match of fieldset[1].matchAll(regex)) {
      const ingredientName = oneLine(match[1]);
      if (!ingredientName || groupLabels.has(ingredientName)) continue;
      ingredients.push({ name: ingredientName, amount: oneLine(match[2]) || '适量' });
      if (ingredients.length >= 80) break;
    }
  }
  const stepHtml = source.replace(/<div\b[^>]*class\s*=\s*["'][^"']*\bgrey\b[^"']*["'][^>]*>[\s\S]*?<\/div>/gi, '');
  const steps = [];
  const stepRegex = /<div\b[^>]*class\s*=\s*["'][^"']*\brecipeStep_word\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
  for (const match of stepHtml.matchAll(stepRegex)) {
    const step = oneLine(match[1]).replace(/^\s*\d+\s*[.、:：)）]?\s*/, '').trim();
    if (step) steps.push(step.slice(0, 800));
    if (steps.length >= 80) break;
  }
  const quote = source.match(/<blockquote\b[^>]*class\s*=\s*["'][^"']*\brecipemessage\b[^"']*["'][^>]*>([\s\S]*?)<\/blockquote>/i);
  const recipes = name && ingredients.length && steps.length
    ? [{ name, summary: quote ? oneLine(quote[1]).slice(0, 300) : '', timeMin: null, difficulty: '适中', ingredients, steps, tips: [] }]
    : [];
  return { recipes, title: name };
}

/** 把“食材: 用量”或“食材 用量”拆成结构化食材；没有用量时记为适量。 */
function parseAmountIngredient(text) {
  const clean = oneLine(text).replace(/^[·•\-]\s*/, '').replace(/[:：]\s*$/, '').trim();
  if (!clean) return null;
  let match = clean.match(/^(.{1,30}?)\s*[:：]\s*(.+)$/);
  if (!match) match = clean.match(/^(.{1,30}?)[\s\u3000]+([^\s].{0,39})$/);
  if (match) return { name: match[1].trim(), amount: match[2].trim() };
  return { name: clean.slice(0, 80), amount: '适量' };
}

function metaDescription(source) {
  for (const tag of String(source).matchAll(/<meta\b[^>]*>/gi)) {
    if (!/\bname\s*=\s*["']description["']/i.test(tag[0])) continue;
    const content = tag[0].match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (content) return oneLine(content[1] ?? content[2] ?? '').slice(0, 300);
  }
  return '';
}

/**
 * 豆果美食（douguo.com）：食材放在普通 script 的内嵌 schema.org Recipe 中，
 * 步骤则是页面里的 .stepinfo 块。只读公开页面，不处理登录或反爬验证。
 */
export function extractDouguo(html) {
  const source = String(html ?? '');
  const embedded = extractEmbeddedSchemaRecipes(source)[0];
  if (!embedded) return { recipes: [], title: '' };
  const ingredients = [];
  const seen = new Set();
  for (const raw of embedded.ingredients) {
    const parsed = parseAmountIngredient(typeof raw === 'string' ? raw : raw?.name ?? '');
    if (!parsed) continue;
    const key = normalizeDishName(parsed.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    ingredients.push(parsed);
    if (ingredients.length >= 80) break;
  }
  const steps = [];
  const stepRegex = /<div\b[^>]*class\s*=\s*["'][^"']*\bstepinfo\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
  for (const match of source.matchAll(stepRegex)) {
    const step = oneLine(match[1])
      .replace(/^\s*步骤\s*\d+\s*[.、:：．)）]?\s*/, '')
      .replace(/^\s*\d+\s*[.、:：．)）]\s*/, '')
      .trim();
    if (step) steps.push(step.slice(0, 800));
    if (steps.length >= 80) break;
  }
  if (!ingredients.length || !steps.length) return { recipes: [], title: embedded.name };
  return {
    recipes: [{
      name: embedded.name,
      summary: embedded.summary || '',
      timeMin: embedded.timeMin,
      difficulty: '适中',
      ingredients,
      steps,
      tips: [],
    }],
    title: embedded.name,
  };
}

/**
 * 百度经验：按 h2 小节切块，食材在“食材”块的 content-list-text，
 * 步骤在“方法/步骤”块的 li > content-list-text（可能含小标题和正文两段）。
 */
export function extractJingyan(html) {
  const source = String(html ?? '');
  const titleMatch = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? oneLine(titleMatch[1]).replace(/[-_—|]\s*百度经验[\s\S]*$/i, '').trim() : '';
  const headings = [...source.matchAll(/<h2\b[^>]*class\s*=\s*["'][^"']*\bexp-content-head\b[^"']*["'][^>]*>([\s\S]*?)<\/h2>/gi)];
  const ingredients = [];
  const seen = new Set();
  const steps = [];
  for (let index = 0; index < headings.length; index++) {
    const heading = headings[index];
    const label = oneLine(heading[1]);
    const end = headings[index + 1]?.index ?? source.length;
    const body = source.slice(heading.index + heading[0].length, end);
    if (/食材|用料|配料|主料|辅料|调料/.test(label)) {
      for (const item of body.matchAll(/<div\b[^>]*class\s*=\s*["'][^"']*\bcontent-list-text\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)) {
        const parsed = parseAmountIngredient(stripTags(item[1]));
        if (!parsed) continue;
        const key = normalizeDishName(parsed.name);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        ingredients.push(parsed);
        if (ingredients.length >= 80) break;
      }
    }
    if (/步骤|做法|方法/.test(label)) {
      for (const item of body.matchAll(/<li\b[^>]*class\s*=\s*["'][^"']*\bexp-content-list\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi)) {
        const textMatch = item[1].match(/<div\b[^>]*class\s*=\s*["'][^"']*\bcontent-list-text\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
        const lines = stripTags(textMatch ? textMatch[1] : '')
          .split('\n').map((line) => line.trim()).filter(Boolean);
        if (!lines.length) continue;
        const first = lines[0].replace(/^\s*\d+\s*[.、:：)）]\s*/, '');
        const rest = lines.slice(1).join(' ');
        const joined = rest
          ? `${first}${/[。！？.!?：:]$/.test(first) ? '' : '：'}${rest}`
          : first;
        const step = joined.replace(/\s+/g, ' ').trim();
        if (step) steps.push(step.slice(0, 800));
        if (steps.length >= 80) break;
      }
    }
  }
  if (!title || !ingredients.length || !steps.length) return { recipes: [], title };
  return {
    recipes: [{
      name: title.slice(0, 120),
      summary: metaDescription(source),
      timeMin: null,
      difficulty: '适中',
      ingredients,
      steps,
      tips: [],
    }],
    title,
  };
}

function compareKey(value) {
  return normalizeDishName(value)
    .replace(/西红柿/g, '番茄')
    .replace(/西蓝花/g, '西兰花')
    .replace(/马铃薯|洋芋/g, '土豆')
    .replace(/圆白菜|卷心菜/g, '包菜');
}

/** 判断网页菜谱是否确实对应我们搜索的菜（避免抓到别的菜或网站导航标题）。 */
export function recipeNameMatches(targetName, candidateName) {
  const target = compareKey(targetName);
  const candidate = compareKey(candidateName);
  if (target.length < 2 || candidate.length < 2) return false;
  if (candidate === target || candidate.includes(target) || target.includes(candidate)) return true;
  const builtin = findBuiltinRecipe(targetName);
  if (!builtin) return false;
  const builtinKeys = [builtin.name, ...(builtin.aliases ?? [])].map(compareKey);
  return builtinKeys.some((key) => key.length >= 2 && (candidate.includes(key) || key.includes(candidate)) && Math.min(candidate.length, key.length) >= 2);
}

/** 依次尝试 JSON-LD、美食天下、豆果和百度经验规则；返回与菜名匹配的菜谱或 null。 */
export function extractRecipeFromHtml(html, targetName) {
  const candidates = [];
  const extractors = [
    extractJsonLdRecipes,
    (source) => extractMeishichina(source).recipes,
    (source) => extractDouguo(source).recipes,
    (source) => extractJingyan(source).recipes,
  ];
  for (const extractor of extractors) {
    if (candidates.length) break;
    let recipes;
    try { recipes = extractor(html); } catch { continue; }
    for (const recipe of recipes) {
      if (recipeNameMatches(targetName, recipe.name)) candidates.push(recipe);
    }
  }
  const recipe = candidates[0] ?? null;
  if (!recipe) return null;
  return {
    name: recipe.name,
    summary: recipe.summary ?? '',
    timeMin: recipe.timeMin ?? null,
    difficulty: recipe.difficulty ?? '适中',
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    tips: recipe.tips ?? [],
  };
}

function detectCharset(contentType, bytes) {
  const headerCharset = /charset\s*=\s*["']?\s*([^;"'\s]+)/i.exec(contentType)?.[1];
  if (headerCharset) return headerCharset.toLowerCase();
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 4096));
  return /<meta[^>]+charset\s*=\s*["']?\s*([^"'\s/>]+)/i.exec(head)?.[1]?.toLowerCase() ?? 'utf-8';
}

function decodeBytes(bytes, contentType) {
  const charset = detectCharset(contentType ?? '', bytes);
  try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

async function readLimited(response, maxBytes) {
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.byteLength > maxBytes) throw new WebLookupError('PAGE_TOO_LARGE', '网页内容过大，已跳过。');
    return buffer;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new WebLookupError('PAGE_TOO_LARGE', '网页内容过大，已跳过。');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

async function fetchLimited(url, { fetchImpl = globalThis.fetch, timeoutMs = 7000, maxBytes = 1_600_000 } = {}) {
  if (!isSafePublicUrl(url)) throw new WebLookupError('UNSAFE_URL', '该链接不是可访问的公网网页。');
  if (typeof fetchImpl !== 'function') throw new WebLookupError('WEB_UNAVAILABLE', '当前运行环境不支持联网抓取。');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(Math.max(timeoutMs, 1000), 15000));
  try {
    const response = await fetchImpl(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
    });
    if (!response.ok) throw new WebLookupError('HTTP_ERROR', `网页返回 ${response.status}`);
    const contentType = response.headers.get('content-type') ?? '';
    if (/^(image|video|audio)\//i.test(contentType) || /application\/(pdf|zip|octet-stream)/i.test(contentType)) {
      throw new WebLookupError('NOT_HTML', '这不是网页内容。');
    }
    const bytes = await readLimited(response, maxBytes);
    return { html: decodeBytes(bytes, contentType), url: response.url || url };
  } catch (error) {
    if (error instanceof WebLookupError) throw error;
    if (error?.name === 'AbortError' || controller.signal.aborted) throw new WebLookupError('TIMEOUT', '网页响应超时');
    throw new WebLookupError('NETWORK_ERROR', '暂时无法访问这个网页');
  } finally {
    clearTimeout(timer);
  }
}

function siteName(url) {
  try { return new URL(url).hostname.replace(/^www\./i, ''); } catch { return '网页菜谱'; }
}

/**
 * 抓取流程：搜索“菜名 做法” → 依次打开前面的结果 → 抽取并校验菜谱。
 * 任一环节失败都不抛给用户底层细节，只报告是否网络不可用/没找到菜谱。
 */
export async function fetchWebRecipe(name, options = {}) {
  const { fetchImpl = globalThis.fetch, timeoutMs = 6000, maxCandidates = 4, fetchPage = fetchLimited, searchPage = searchRecipes } = options;
  let results;
  try {
    results = await searchPage(name, { fetchImpl, timeoutMs });
  } catch (error) {
    if (error instanceof WebLookupError) {
      if (['NETWORK_ERROR', 'TIMEOUT', 'HTTP_ERROR', 'WEB_UNAVAILABLE'].includes(error.code)) {
        throw new WebLookupError('WEB_UNAVAILABLE', '联网搜索暂时不可用，请稍后再试。');
      }
      throw error;
    }
    throw new WebLookupError('WEB_UNAVAILABLE', '联网搜索暂时不可用，请稍后再试。');
  }
  if (!results.length) throw new WebLookupError('WEB_NOT_FOUND', '没有搜到合适的中文菜谱网页。');
  let reachedAnyPage = false;
  for (const result of results.slice(0, maxCandidates)) {
    if (!isSafePublicUrl(result.url)) continue;
    let page;
    try {
      page = await fetchPage(result.url, { fetchImpl, timeoutMs });
      reachedAnyPage = true;
    } catch {
      continue;
    }
    const found = extractRecipeFromHtml(page.html, name);
    if (!found) continue;
    return {
      summary: found.summary,
      timeMin: found.timeMin,
      difficulty: found.difficulty,
      ingredients: found.ingredients,
      steps: found.steps,
      tips: found.tips,
      source: {
        type: 'web',
        name: siteName(page.url || result.url),
        url: page.url || result.url,
        fetchedAt: new Date().toISOString(),
      },
    };
  }
  if (!reachedAnyPage) throw new WebLookupError('WEB_UNAVAILABLE', '搜到了结果，但菜谱网页暂时打不开，请稍后重试。');
  throw new WebLookupError('WEB_NOT_FOUND', '搜到了网页，但没能解析出完整菜谱，可以换成 AI 生成或手动填写。');
}

function searchName(value) {
  return String(value ?? '').replace(/["“”'‘’<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
}

export async function searchBing(name, { fetchImpl = globalThis.fetch, timeoutMs = 7000 } = {}) {
  if (typeof fetchImpl !== 'function') throw new WebLookupError('WEB_UNAVAILABLE', '当前运行环境不支持联网抓取。');
  const cleanName = searchName(name);
  const query = encodeURIComponent(`"${cleanName}" 的做法`);
  const url = `https://cn.bing.com/search?q=${query}&format=rss&setlang=zh-Hans&cc=cn`;
  const page = await fetchLimited(url, { fetchImpl, timeoutMs, maxBytes: 1_500_000 });
  return parseBingRss(page.html, 8);
}

/** 已知打不开、需要登录/脚本验证、或实测没有可抽取正文的站点，不再浪费抓取次数。 */
const UNPARSABLE_HOST = /(^|\.)(zhihu\.com|sohu\.com|toutiao\.com|jianshu\.com|xiachufang\.com|meishichina\.com|baike\.baidu\.com|zhidao\.baidu\.com|haokan\.baidu\.com|tieba\.baidu\.com|bilibili\.com|douyin\.com|ixigua\.com|kuaishou\.com|iqiyi\.com|youku\.com|v\.qq\.com|mgtv\.com|360kan\.com|so\.com|360\.cn|bing\.com|hao\.360\.com)$/i;

function isPreferredRecipeHost(hostname) {
  return /(^|\.)(douguo\.com|jingyan\.baidu\.com)$/i.test(hostname);
}

function cleanResultUrl(rawUrl) {
  try {
    const url = new URL(decodeHtml(String(rawUrl).trim()));
    if (!/^https?:$/.test(url.protocol) || UNPARSABLE_HOST.test(url.hostname)) return null;
    if (/\/(category|mofang|tag|search|video|videos|play)\//i.test(url.pathname)) return null;
    // 360 会给豆果/经验链接拼上来源跟踪参数，甚至带重复的 .html 后缀；菜谱地址本身不需要查询串。
    if (isPreferredRecipeHost(url.hostname)) url.search = '';
    url.hash = '';
    return url.href;
  } catch { return null; }
}

/** 解析 360 搜索结果主列表（li.res-list）的标题与真实地址 data-mdurl；忽略广告、视频和热榜。 */
export function parse360Results(html, limit = 20) {
  const source = String(html ?? '');
  const results = [];
  const seen = new Set();
  const chunks = source.split(/<li\b[^>]*class\s*=\s*["'][^"']*\bres-list\b[^"']*["'][^>]*>/i).slice(1);
  for (const chunk of chunks) {
    const headEnd = chunk.search(/<\/h3\s*>/i);
    const head = headEnd >= 0 ? chunk.slice(0, headEnd + 5) : chunk.slice(0, 1800);
    const anchor = head.match(/<a\b[^>]*\bdata-mdurl\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>([\s\S]*?)<\/a>/i);
    if (!anchor) continue;
    const url = cleanResultUrl(anchor[1] ?? anchor[2]);
    if (!url) continue;
    const key = url.replace(/\/$/, '').toLowerCase();
    if (seen.has(key)) continue;
    const title = oneLine(anchor[3]).slice(0, 160);
    if (!title) continue;
    seen.add(key);
    results.push({ title, url });
    if (results.length >= limit) break;
  }
  return results;
}

async function query360(query, { fetchImpl, timeoutMs = 7000 } = {}) {
  const url = `https://www.so.com/s?q=${encodeURIComponent(query)}`;
  const page = await fetchLimited(url, { fetchImpl, timeoutMs, maxBytes: 1_800_000 });
  return parse360Results(page.html, 20);
}

/**
 * 联网检索：360 搜索的中文网页结果比 RSS 更贴近菜谱；优先尝试实测可解析的
 * 豆果、百度经验公开页面，命中不到时再用定向查询及带引号的 Bing 兜底。
 */
export async function searchRecipes(name, options = {}) {
  const { fetchImpl = globalThis.fetch, timeoutMs = 7000 } = options;
  if (typeof fetchImpl !== 'function') throw new WebLookupError('WEB_UNAVAILABLE', '当前运行环境不支持联网抓取。');
  const cleanName = searchName(name);
  if (!cleanName) return [];
  const byUrl = new Map();
  let requests = 0;
  let failures = 0;
  let lastError = null;
  const add = (items) => {
    for (const item of items) {
      if (!cleanResultUrl(item.url)) continue;
      const key = item.url.replace(/\/$/, '').toLowerCase();
      if (!byUrl.has(key)) byUrl.set(key, item);
    }
  };
  const hostPriority = (url) => {
    try {
      const hostname = new URL(url).hostname;
      if (/^jingyan\.baidu\.com$/i.test(hostname)) return 2;
      if (/(^|\.)douguo\.com$/i.test(hostname)) return 1;
    } catch { /* 已过滤 */ }
    return 0;
  };
  const hasPreferred = () => [...byUrl.values()].some((item) => hostPriority(item.url) > 0);
  const queries = [
    `${cleanName} 做法`,
    `site:douguo.com ${cleanName} 做法`,
    `site:jingyan.baidu.com ${cleanName} 做法`,
  ];
  // 三个查询都执行：经验页面通常更稳定，豆果菜谱更多，准备两类候选可以互相兜底。
  for (const query of queries) {
    requests++;
    try { add(await query360(query, { fetchImpl, timeoutMs })); }
    catch (error) { failures++; lastError = error; }
  }
  if (!hasPreferred()) {
    requests++;
    try { add(await searchBing(cleanName, { fetchImpl, timeoutMs })); }
    catch (error) { failures++; lastError = error; }
  }
  const all = [...byUrl.values()];
  all.sort((a, b) => hostPriority(b.url) - hostPriority(a.url));
  if (!all.length && requests > 0 && failures === requests) {
    if (lastError instanceof WebLookupError) throw lastError;
    throw new WebLookupError('WEB_UNAVAILABLE', '联网搜索暂时不可用，请稍后再试。');
  }
  return all;
}
