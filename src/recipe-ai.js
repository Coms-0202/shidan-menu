/**
 * 可选的 AI 菜谱生成：兼容 OpenAI Chat Completions 协议的接口均可使用。
 * API Key 只在本次请求的 Authorization 头里使用，不会写日志或返回给浏览器。
 */

export class AiLookupError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AiLookupError';
    this.code = code;
  }
}

const SYSTEM_PROMPT = [
  '你是一位擅长中国家庭厨房的菜谱编辑，要为用户写出可以照着做的菜谱。',
  '请根据用户给出的菜名，写一份适合普通家庭、用量清楚、步骤简洁的中文菜谱。',
  '只输出一个 JSON 对象，不要输出 Markdown、代码块或任何额外解释。',
  'JSON 必须包含这些字段：',
  '{"summary":"一句话介绍（不超过60字）","timeMin":25,"difficulty":"简单|适中|进阶",',
  '"ingredients":[{"name":"食材名","amount":"用量，如 2个 / 300克 / 适量"}],',
  '"steps":["一步一句，按先后顺序，写明火候和时间"],"tips":["1到2条实用小贴士"]}',
  '食材至少 3 项，步骤至少 3 步。不要编造菜名。如果你完全无法判断用户输入的是否为一道菜，返回 {"error":"无法识别这道菜"}。',
].join('\n');

function extractJson(text) {
  let value = String(text ?? '').trim();
  const fenced = value.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) value = fenced[1].trim();
  try { return JSON.parse(value); } catch { /* 继续尝试截取最外层对象 */ }
  const start = value.indexOf('{');
  const end = value.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(value.slice(start, end + 1)); } catch { /* 下面统一报错 */ }
  }
  throw new AiLookupError('AI_BAD_RESPONSE', 'AI 返回的内容不是有效的菜谱格式，可以重试或手动填写。');
}

function normalizeAiRecipe(raw, model) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AiLookupError('AI_BAD_RESPONSE', 'AI 返回的内容不是有效的菜谱格式，可以重试或手动填写。');
  }
  if (raw.error) {
    throw new AiLookupError('AI_UNKNOWN_DISH', 'AI 无法识别这道菜，请检查菜名，或者手动填写制作方法。');
  }
  const asText = (value, max = 800) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  let ingredients = [];
  if (Array.isArray(raw.ingredients)) {
    ingredients = raw.ingredients
      .map((item) => {
        if (typeof item === 'string') return { name: asText(item, 40), amount: '适量' };
        if (!item || typeof item !== 'object') return null;
        return { name: asText(item.name ?? item.ingredient ?? '', 40), amount: asText(item.amount ?? item.quantity ?? '适量', 60) || '适量' };
      })
      .filter((item) => item && item.name);
  }
  let steps = [];
  if (Array.isArray(raw.steps)) {
    steps = raw.steps
      .map((step) => (typeof step === 'string' ? step : typeof step?.text === 'string' ? step.text : ''))
      .map((step) => step.trim().slice(0, 800))
      .filter(Boolean);
  }
  if (ingredients.length < 2 || steps.length < 2) {
    throw new AiLookupError('AI_BAD_RESPONSE', 'AI 返回的菜谱不够完整，可以重试或手动填写。');
  }
  const tips = Array.isArray(raw.tips)
    ? raw.tips.map((tip) => asText(tip, 400)).filter(Boolean).slice(0, 6)
    : typeof raw.tips === 'string' && raw.tips.trim() ? [raw.tips.trim().slice(0, 400)] : [];
  const timeValue = Number(raw.timeMin);
  return {
    summary: asText(raw.summary, 300),
    timeMin: Number.isFinite(timeValue) && timeValue > 0 && timeValue <= 1440 ? Math.round(timeValue) : null,
    difficulty: ['简单', '适中', '进阶'].includes(raw.difficulty) ? raw.difficulty : '适中',
    ingredients: ingredients.slice(0, 60),
    steps: steps.slice(0, 60),
    tips,
    source: { type: 'ai', name: `AI 生成 · ${model}`.slice(0, 80), url: '', fetchedAt: new Date().toISOString() },
  };
}

function endpointFromBase(baseUrl) {
  const base = String(baseUrl ?? '').trim().replace(/\/+$/, '');
  if (!base) throw new AiLookupError('AI_NOT_CONFIGURED', '请先在设置里填写 AI 接口地址。');
  return /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
}

function statusMessage(status) {
  if (status === 400) return 'AI 接口不理解这次请求（400），请检查模型名称是否正确。';
  if (status === 401 || status === 403) return 'AI 接口认证失败，请检查 API Key 是否正确。';
  if (status === 404) return '没有找到 AI 接口（404），请检查接口地址和模型名称。';
  if (status === 429) return 'AI 接口请求太频繁或余额不足，请稍后再试。';
  if (status >= 500) return 'AI 服务暂时不可用，请稍后再试。';
  return `AI 接口返回错误（${status}），请稍后再试。`;
}

/**
 * @param {string} name 菜名
 * @param {{apiKey: string, baseUrl: string, model: string, timeoutMs?: number, fetchImpl?: typeof fetch, now?: () => Date}} config
 */
export async function generateRecipeWithAi(name, config) {
  const { apiKey, baseUrl, model = 'deepseek-chat', timeoutMs = 25000, fetchImpl = globalThis.fetch } = config;
  if (!apiKey) throw new AiLookupError('AI_NOT_CONFIGURED', '还没有配置 AI API Key。');
  if (typeof fetchImpl !== 'function') throw new AiLookupError('AI_UNAVAILABLE', '当前运行环境不支持 AI 请求。');
  const endpoint = endpointFromBase(baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(Math.max(timeoutMs, 1000), 60000));
  let response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        stream: false,
        temperature: 0.5,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `请为「${String(name).slice(0, 30)}」写一份家常做法。只返回 JSON。` },
        ],
      }),
    });
  } catch (error) {
    clearTimeout(timer);
    if (error?.name === 'AbortError' || controller.signal.aborted) {
      throw new AiLookupError('AI_TIMEOUT', 'AI 生成超时了，请稍后重试，或在设置里换一个更快的模型。');
    }
    throw new AiLookupError('AI_UNAVAILABLE', '连接不上 AI 接口，请检查接口地址和网络。');
  }
  try {
    if (!response.ok) {
      // 读掉响应体以释放连接；不把可能包含敏感信息的原始错误直接发给前端。
      await response.text().catch(() => '');
      throw new AiLookupError('AI_REQUEST_FAILED', statusMessage(response.status));
    }
    let payload;
    try { payload = await response.json(); } catch { throw new AiLookupError('AI_BAD_RESPONSE', 'AI 接口返回的内容不是 JSON，请检查接口地址。'); }
    const content = payload?.choices?.[0]?.message?.content ?? payload?.choices?.[0]?.text;
    if (typeof content !== 'string' || !content.trim()) {
      throw new AiLookupError('AI_BAD_RESPONSE', 'AI 没有返回菜谱内容，请稍后重试。');
    }
    return normalizeAiRecipe(extractJson(content), model);
  } finally {
    clearTimeout(timer);
  }
}

