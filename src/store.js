import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  ALLOWED_AVOID_DAYS,
  ALLOWED_COUNTS,
  APP_NAME,
  APP_VERSION,
  AppError,
  CATEGORIES,
  DIFFICULTIES,
  TIME_ZONE,
} from './constants.js';
import {
  BUILTIN_RECIPES,
  SEED_KEYS,
  getBuiltinRecipe,
  listBuiltinNames,
  normalizeDishName,
  recipeFromBuiltin,
} from './recipes.js';

const HISTORY_LIMIT = 30;
const MAX_DISHES = 500;
const RECIPE_SOURCES = new Set(['builtin', 'web', 'ai', 'manual']);
const SLOT_IDS = {
  1: [['any']],
  2: [['荤菜'], ['素菜']],
  3: [['荤菜'], ['素菜'], ['汤羹', '主食']],
  4: [['荤菜'], ['素菜'], ['汤羹'], ['主食', '凉菜', '其他']],
  5: [['荤菜'], ['荤菜'], ['素菜'], ['汤羹'], ['主食', '凉菜', '其他']],
};

function clone(value) {
  return value === undefined ? undefined : structuredClone(value);
}

function nowIso(date) {
  return date.toISOString();
}

/** 用 Intl 取出上海当地日期，避免服务器系统时区不同造成跨天错误。 */
export function todayInShanghai(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function cleanName(value) {
  return String(typeof value === 'string' ? value : '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanLine(value, maxLength) {
  return String(typeof value === 'string' ? value : '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .slice(0, maxLength);
}

function isValidHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function defaultSettings() {
  return {
    servings: 3,
    balance: true,
    avoidRecentDays: 3,
    ai: { enabled: false, baseUrl: '', model: '', apiKey: '' },
  };
}

function defaultData() {
  return {
    version: 1,
    settings: defaultSettings(),
    dishes: [],
    daily: null,
    history: [],
    meta: { seeded: false, updatedAt: null },
  };
}

/** 校验并清理来自接口或 AI/网页的手动菜谱对象。 */
export function sanitizeRecipe(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new AppError(422, 'INVALID_RECIPE', '菜谱内容格式不正确。');
  }

  const ingredients = Array.isArray(input.ingredients)
    ? input.ingredients
        .map((item) => {
          if (typeof item === 'string') return { name: cleanLine(item, 40), amount: '适量' };
          if (!item || typeof item !== 'object') return null;
          return { name: cleanLine(item.name, 40), amount: cleanLine(item.amount, 60) || '适量' };
        })
        .filter((item) => item && item.name)
    : [];
  const steps = Array.isArray(input.steps)
    ? input.steps.map((step) => cleanLine(step, 800)).filter(Boolean)
    : [];

  if (!ingredients.length || !steps.length) {
    throw new AppError(422, 'INCOMPLETE_RECIPE', '菜谱至少需要一项食材和一条制作步骤。');
  }
  if (ingredients.length > 80 || steps.length > 80) {
    throw new AppError(422, 'RECIPE_TOO_LARGE', '菜谱内容太长了，请精简后再保存。');
  }

  const tips = Array.isArray(input.tips)
    ? input.tips
        .map((tip) => cleanLine(tip, 400))
        .filter(Boolean)
        .slice(0, 12)
    : [];
  const timeValue = Number(input.timeMin);
  const timeMin = Number.isFinite(timeValue) && timeValue > 0 && timeValue <= 1440 ? Math.round(timeValue) : null;
  const sourceInput = input.source && typeof input.source === 'object' ? input.source : {};
  const sourceType = RECIPE_SOURCES.has(sourceInput.type) ? sourceInput.type : 'manual';
  const fallbackNames = { builtin: '内置菜谱', web: '网页菜谱', ai: 'AI 生成', manual: '手动填写' };
  const url = typeof sourceInput.url === 'string' && sourceInput.url.length <= 500 && isValidHttpUrl(sourceInput.url)
    ? sourceInput.url
    : '';

  return {
    summary: cleanLine(input.summary, 300),
    timeMin,
    difficulty: DIFFICULTIES.includes(input.difficulty) ? input.difficulty : '适中',
    ingredients: ingredients.slice(0, 80),
    steps,
    tips,
    source: {
      type: sourceType,
      name: cleanLine(sourceInput.name, 80) || fallbackNames[sourceType],
      url: sourceType === 'web' ? url : '',
      fetchedAt: typeof sourceInput.fetchedAt === 'string' ? sourceInput.fetchedAt.slice(0, 40) : null,
    },
  };
}

export class MenuStore {
  /**
   * @param {{dataFile: string, rng?: (() => number), now?: (() => Date), env?: Record<string,string>, logger?: Console}} options
   */
  constructor({ dataFile, rng = Math.random, now = () => new Date(), env = {}, logger = console }) {
    this.dataFile = dataFile;
    this.rng = rng;
    this.now = now;
    this.env = env;
    this.logger = logger;
    this.data = defaultData();
    this.loaded = false;
    this.writeQueue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(path.dirname(this.dataFile), { recursive: true });
    try {
      const raw = await fs.readFile(this.dataFile, 'utf8');
      this.data = this.normalizeData(JSON.parse(raw));
      this.data.meta.seeded = true;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        if (error instanceof SyntaxError) {
          throw new Error(`数据文件 ${this.dataFile} 不是合法的 JSON，请先备份并修复后再启动。`);
        }
        throw error;
      }
      this.data = defaultData();
      this.addSeeds(this.now());
      this.loaded = true;
      await this.save();
    }
    this.loaded = true;
    this.ensureDaily();
    await this.save();
    return this;
  }

  normalizeData(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('数据文件结构异常：根节点必须是对象。');
    const data = defaultData();
    const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    if (ALLOWED_COUNTS.includes(settings.servings)) data.settings.servings = settings.servings;
    if (typeof settings.balance === 'boolean') data.settings.balance = settings.balance;
    if (ALLOWED_AVOID_DAYS.includes(settings.avoidRecentDays)) data.settings.avoidRecentDays = settings.avoidRecentDays;
    const ai = settings.ai && typeof settings.ai === 'object' ? settings.ai : {};
    data.settings.ai = {
      enabled: Boolean(ai.enabled),
      baseUrl: typeof ai.baseUrl === 'string' && isValidHttpUrl(ai.baseUrl) ? ai.baseUrl.trim().slice(0, 300) : '',
      model: typeof ai.model === 'string' ? ai.model.trim().slice(0, 100) : '',
      apiKey: typeof ai.apiKey === 'string' ? ai.apiKey.trim().slice(0, 500) : '',
    };
    data.dishes = (Array.isArray(raw.dishes) ? raw.dishes : [])
      .filter((dish) => dish && typeof dish.id === 'string' && typeof dish.name === 'string')
      .slice(0, MAX_DISHES)
      .map((dish) => {
        let recipe = null;
        if (dish.recipe) {
          try {
            recipe = sanitizeRecipe(dish.recipe);
          } catch {
            recipe = null;
          }
        }
        return {
          id: dish.id,
          name: cleanName(dish.name).slice(0, 30) || '未命名菜品',
          category: CATEGORIES.includes(dish.category) ? dish.category : '其他',
          createdAt: typeof dish.createdAt === 'string' ? dish.createdAt : nowIso(this.now()),
          updatedAt: typeof dish.updatedAt === 'string' ? dish.updatedAt : nowIso(this.now()),
          recipe,
        };
      });
    data.daily = raw.daily && typeof raw.daily.date === 'string' && Array.isArray(raw.daily.dishIds)
      ? { date: raw.daily.date.slice(0, 10), dishIds: raw.daily.dishIds.filter((id) => typeof id === 'string') }
      : null;
    data.history = (Array.isArray(raw.history) ? raw.history : [])
      .filter((item) => item && typeof item.date === 'string' && Array.isArray(item.dishIds))
      .map((item) => ({ date: item.date.slice(0, 10), dishIds: item.dishIds.filter((id) => typeof id === 'string') }))
      .slice(0, HISTORY_LIMIT);
    data.meta = { seeded: Boolean(raw.meta?.seeded), updatedAt: raw.meta?.updatedAt ?? null };
    return data;
  }

  addSeeds(date) {
    let index = 0;
    for (const key of SEED_KEYS) {
      const template = getBuiltinRecipe(key);
      if (!template) continue;
      const stamp = nowIso(new Date(date.getTime() + index));
      this.data.dishes.push({
        id: `seed-${key}`,
        name: template.name,
        category: template.category,
        createdAt: stamp,
        updatedAt: stamp,
        recipe: recipeFromBuiltin(template),
      });
      index += 1;
    }
  }

  assertLoaded() {
    if (!this.loaded) throw new Error('MenuStore 尚未初始化');
  }

  /** AI 是否真的可用：环境变量里的 API Key 优先补位，保存的 Key 不回传给前端。 */
  getEffectiveAi() {
    const ai = this.data.settings.ai;
    const envKey = typeof this.env.MENU_AI_API_KEY === 'string' ? this.env.MENU_AI_API_KEY.trim() : '';
    const apiKey = envKey || ai.apiKey.trim();
    const baseUrl = ai.baseUrl.trim()
      || (typeof this.env.MENU_AI_BASE_URL === 'string' && this.env.MENU_AI_BASE_URL.trim())
      || (apiKey ? 'https://api.deepseek.com/v1' : '');
    const model = ai.model.trim()
      || (typeof this.env.MENU_AI_MODEL === 'string' && this.env.MENU_AI_MODEL.trim())
      || 'deepseek-chat';
    const enabled = Boolean(apiKey) && (ai.enabled || Boolean(envKey));
    return { enabled, apiKey, baseUrl, model };
  }

  getPublicState() {
    this.assertLoaded();
    const date = this.now();
    const effectiveAi = this.getEffectiveAi();
    return {
      app: { name: APP_NAME, version: APP_VERSION },
      today: todayInShanghai(date),
      now: nowIso(date),
      dishes: clone(this.data.dishes),
      daily: clone(this.data.daily),
      history: clone([...this.data.history].sort((a, b) => b.date.localeCompare(a.date))),
      settings: {
        servings: this.data.settings.servings,
        balance: this.data.settings.balance,
        avoidRecentDays: this.data.settings.avoidRecentDays,
        ai: {
          enabled: this.data.settings.ai.enabled,
          baseUrl: this.data.settings.ai.baseUrl,
          model: this.data.settings.ai.model,
          hasKey: Boolean(effectiveAi.apiKey),
          storedKey: Boolean(this.data.settings.ai.apiKey),
          envKey: Boolean(this.env.MENU_AI_API_KEY),
          ready: effectiveAi.enabled,
          effectiveModel: effectiveAi.model,
        },
      },
      categories: [...CATEGORIES],
      difficulties: [...DIFFICULTIES],
      allowedCounts: [...ALLOWED_COUNTS],
      allowedAvoidDays: [...ALLOWED_AVOID_DAYS],
      builtinNames: listBuiltinNames(),
      builtinRecipeCount: BUILTIN_RECIPES.length,
      limits: { maxDishes: MAX_DISHES },
    };
  }

  getDish(id) {
    const dish = this.data.dishes.find((item) => item.id === id);
    if (!dish) throw new AppError(404, 'DISH_NOT_FOUND', '这道菜不在你的菜库里，可能已经被删除。');
    return dish;
  }

  // ---------- 每日推荐 ----------

  pickDishes(count, { previousIds = [], allowSame = false } = {}) {
    const dishes = this.data.dishes;
    if (!dishes.length) return [];
    const today = todayInShanghai(this.now());
    const recent = new Set();
    const avoidDays = this.data.settings.avoidRecentDays;
    if (avoidDays > 0) {
      const todayTime = Date.parse(`${today}T00:00:00Z`);
      for (const entry of this.data.history) {
        const diff = Math.round((todayTime - Date.parse(`${entry.date}T00:00:00Z`)) / 86400000);
        if (diff >= 1 && diff <= avoidDays) entry.dishIds.forEach((id) => recent.add(id));
      }
    }

    const byId = new Map(dishes.map((dish) => [dish.id, dish]));
    const prevSet = new Set(previousIds);
    const maxAttempts = previousIds.length && !allowSame ? 16 : 1;
    let last = [];

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const selected = [];
      const used = new Set();
      const take = (candidates) => {
        if (!candidates.length) return;
        const index = Math.min(candidates.length - 1, Math.floor(this.rng() * candidates.length));
        const [picked] = candidates.splice(index, 1);
        selected.push(picked);
        used.add(picked.id);
      };
      const fresh = (list) => list.filter((dish) => !recent.has(dish.id));

      if (!this.data.settings.balance || count === 1) {
        const pool = fresh(dishes);
        const source = pool.length >= count ? [...pool] : [...dishes];
        while (selected.length < count && source.length) take(source);
      } else {
        const plan = SLOT_IDS[count] ?? SLOT_IDS[3];
        for (const allowedCategories of plan) {
          if (allowedCategories[0] === 'any') {
            const pool = fresh(dishes.filter((dish) => !used.has(dish.id)));
            take(pool.length ? pool : dishes.filter((dish) => !used.has(dish.id)));
            continue;
          }
          const unused = dishes.filter((dish) => !used.has(dish.id) && allowedCategories.includes(dish.category));
          const preferred = fresh(unused);
          take(preferred.length ? preferred : unused);
        }
        // 菜库分类不全时，用剩余菜品随机补齐，而不是报错。
        while (selected.length < count && selected.length < dishes.length) {
          const remaining = dishes.filter((dish) => !used.has(dish.id));
          const preferred = fresh(remaining);
          take(preferred.length ? preferred : remaining);
        }
      }

      last = selected.map((dish) => dish.id);
      const sameAsPrevious = previousIds.length > 0
        && last.length === prevSet.size
        && last.every((id) => prevSet.has(id));
      if (allowSame || !sameAsPrevious) return last;
    }
    return last;
  }

  /** 返回 true 表示 daily 被替换过（跨日或重新抽取）。 */
  ensureDaily({ force = false } = {}) {
    this.assertLoaded();
    const today = todayInShanghai(this.now());
    let changed = false;
    if (this.data.daily && this.data.daily.date !== today) {
      const yesterday = this.data.daily;
      this.data.history = [
        { date: yesterday.date, dishIds: [...yesterday.dishIds] },
        ...this.data.history.filter((entry) => entry.date !== yesterday.date),
      ].slice(0, HISTORY_LIMIT);
      this.data.daily = null;
      changed = true;
    }
    const existingIds = new Set(this.data.dishes.map((dish) => dish.id));
    const valid = this.data.daily
      && this.data.daily.date === today
      && this.data.daily.dishIds.length === Math.min(this.data.settings.servings, this.data.dishes.length)
      && new Set(this.data.daily.dishIds).size === this.data.daily.dishIds.length
      && this.data.daily.dishIds.every((id) => existingIds.has(id));
    if (!valid || force) {
      this.data.daily = {
        date: today,
        dishIds: this.pickDishes(this.data.settings.servings, { previousIds: force ? this.data.daily?.dishIds ?? [] : [] }),
      };
      changed = true;
    }
    return changed;
  }

  async refreshDaily() {
    this.assertLoaded();
    if (!this.data.dishes.length) throw new AppError(409, 'EMPTY_LIBRARY', '菜库还是空的，先添加几道菜再搭配吧。');
    this.ensureDaily();
    const previous = [...this.data.daily.dishIds];
    const allowSame = this.data.settings.servings >= this.data.dishes.length;
    this.data.daily = {
      date: todayInShanghai(this.now()),
      dishIds: this.pickDishes(this.data.settings.servings, { previousIds: previous, allowSame }),
    };
    await this.commit();
    return this.getPublicState();
  }

  // ---------- 菜库增删改 ----------

  normalizeNewDish(input) {
    if (!input || typeof input !== 'object') throw new AppError(400, 'INVALID_DISH', '请填写菜名和分类。');
    const name = cleanName(input.name).slice(0, 30);
    if (!name) throw new AppError(422, 'NAME_REQUIRED', '菜名不能为空。');
    if (!CATEGORIES.includes(input.category)) throw new AppError(422, 'INVALID_CATEGORY', '请选择一个有效的菜品分类。');
    return { name, category: input.category };
  }

  async addDish(input) {
    this.assertLoaded();
    const { name, category } = this.normalizeNewDish(input);
    if (this.data.dishes.length >= MAX_DISHES) {
      throw new AppError(409, 'LIBRARY_FULL', `菜库最多保存 ${MAX_DISHES} 道菜。`);
    }
    const normalized = normalizeDishName(name);
    if (this.data.dishes.some((dish) => normalizeDishName(dish.name) === normalized)) {
      throw new AppError(409, 'DUPLICATE_DISH', `「${name}」已经在你的菜库里了。`);
    }
    const stamp = nowIso(this.now());
    const dish = { id: `dish-${randomUUID()}`, name, category, createdAt: stamp, updatedAt: stamp, recipe: null };
    this.data.dishes.push(dish);
    if (!this.data.daily || this.data.daily.date !== todayInShanghai(this.now())) {
      this.ensureDaily();
    } else if (this.data.daily.dishIds.length < Math.min(this.data.settings.servings, this.data.dishes.length)) {
      this.ensureDaily({ force: true });
    }
    await this.commit();
    return clone(dish);
  }

  async updateDish(id, patch) {
    this.assertLoaded();
    const dish = this.getDish(id);
    if (!patch || typeof patch !== 'object') throw new AppError(400, 'INVALID_DISH', '没有可保存的修改。');
    const next = { ...dish };
    let categoryChanged = false;
    if (patch.name !== undefined) {
      const name = cleanName(patch.name).slice(0, 30);
      if (!name) throw new AppError(422, 'NAME_REQUIRED', '菜名不能为空。');
      const normalized = normalizeDishName(name);
      if (this.data.dishes.some((item) => item.id !== dish.id && normalizeDishName(item.name) === normalized)) {
        throw new AppError(409, 'DUPLICATE_DISH', `「${name}」已经在你的菜库里了。`);
      }
      next.name = name;
    }
    if (patch.category !== undefined) {
      if (!CATEGORIES.includes(patch.category)) throw new AppError(422, 'INVALID_CATEGORY', '请选择一个有效的菜品分类。');
      categoryChanged = next.category !== patch.category;
      next.category = patch.category;
    }
    next.updatedAt = nowIso(this.now());
    Object.assign(dish, next);
    if (categoryChanged) this.ensureDaily({ force: true });
    await this.commit();
    return clone(dish);
  }

  async deleteDish(id) {
    this.assertLoaded();
    const dish = this.getDish(id);
    this.data.dishes = this.data.dishes.filter((item) => item.id !== id);
    if (this.data.daily?.dishIds.includes(id)) this.ensureDaily({ force: true });
    await this.commit();
    return { id: dish.id, name: dish.name };
  }

  async setRecipe(id, recipeInput) {
    this.assertLoaded();
    const dish = this.getDish(id);
    dish.recipe = sanitizeRecipe(recipeInput);
    dish.updatedAt = nowIso(this.now());
    await this.commit();
    return clone(dish);
  }

  async loadDemo() {
    this.assertLoaded();
    const existing = new Set(this.data.dishes.map((dish) => normalizeDishName(dish.name)));
    const stampDate = this.now();
    const stamp = nowIso(stampDate);
    let added = 0;
    for (const key of SEED_KEYS) {
      const template = getBuiltinRecipe(key);
      if (!template || existing.has(normalizeDishName(template.name))) continue;
      this.data.dishes.push({
        id: `demo-${key}-${randomUUID().slice(0, 8)}`,
        name: template.name,
        category: template.category,
        createdAt: stamp,
        updatedAt: stamp,
        recipe: recipeFromBuiltin(template),
      });
      added += 1;
    }
    if (added && (!this.data.daily || this.data.daily.dishIds.length < Math.min(this.data.settings.servings, this.data.dishes.length))) {
      this.ensureDaily({ force: Boolean(this.data.daily) });
    }
    if (added) await this.commit();
    return { added, state: this.getPublicState() };
  }

  // ---------- 偏好设置 ----------

  async updateSettings(patch) {
    this.assertLoaded();
    if (!patch || typeof patch !== 'object') throw new AppError(400, 'INVALID_SETTINGS', '设置内容格式不正确。');
    const current = this.data.settings;
    const settings = structuredClone(current);
    const before = JSON.stringify({ servings: current.servings, balance: current.balance, avoid: current.avoidRecentDays });
    let regenerate = Boolean(patch.regenerate);

    if (patch.servings !== undefined) {
      if (!ALLOWED_COUNTS.includes(patch.servings)) throw new AppError(422, 'INVALID_SERVINGS', '每日推荐数量只能是 1 到 5 道。');
      settings.servings = patch.servings;
    }
    if (patch.balance !== undefined) {
      if (typeof patch.balance !== 'boolean') throw new AppError(422, 'INVALID_BALANCE', '均衡搭配开关格式不正确。');
      settings.balance = patch.balance;
    }
    if (patch.avoidRecentDays !== undefined) {
      if (!ALLOWED_AVOID_DAYS.includes(patch.avoidRecentDays)) throw new AppError(422, 'INVALID_AVOID_DAYS', '避免重复天数只能是 0、3 或 7 天。');
      settings.avoidRecentDays = patch.avoidRecentDays;
    }
    if (patch.ai !== undefined) {
      if (!patch.ai || typeof patch.ai !== 'object') throw new AppError(422, 'INVALID_AI_SETTINGS', 'AI 设置格式不正确。');
      if (patch.ai.enabled !== undefined) settings.ai.enabled = Boolean(patch.ai.enabled);
      if (patch.ai.baseUrl !== undefined) {
        const baseUrl = cleanLine(patch.ai.baseUrl, 300).replace(/\/+$/, '');
        if (baseUrl && !isValidHttpUrl(baseUrl)) throw new AppError(422, 'INVALID_AI_URL', 'AI 接口地址需要以 http:// 或 https:// 开头。');
        settings.ai.baseUrl = baseUrl;
      }
      if (patch.ai.model !== undefined) settings.ai.model = cleanLine(patch.ai.model, 100);
      if (typeof patch.ai.apiKey === 'string' && patch.ai.apiKey.trim()) {
        settings.ai.apiKey = patch.ai.apiKey.trim().slice(0, 500);
      }
      if (patch.ai.clearApiKey === true) settings.ai.apiKey = '';
    }
    const after = JSON.stringify({ servings: settings.servings, balance: settings.balance, avoid: settings.avoidRecentDays });
    if (after !== before) regenerate = true;
    // 所有字段都校验通过后才一次替换，避免无效请求留下“改了一半”的设置。
    this.data.settings = settings;
    if (regenerate) this.ensureDaily({ force: true });
    await this.commit();
    return this.getPublicState();
  }

  // ---------- 持久化 ----------

  async commit() {
    this.data.meta.updatedAt = nowIso(this.now());
    await this.save();
  }

  save() {
    this.loaded = true;
    const snapshot = JSON.stringify(this.data, null, 2);
    const run = async () => {
      const tempFile = `${this.dataFile}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
      await fs.writeFile(tempFile, snapshot, 'utf8');
      let attempts = 0;
      for (;;) {
        try {
          await fs.rename(tempFile, this.dataFile);
          break;
        } catch (error) {
          attempts += 1;
          if (attempts >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) {
            await fs.rm(tempFile, { force: true }).catch(() => {});
            throw error;
          }
          await new Promise((resolve) => setTimeout(resolve, 25 * attempts));
        }
      }
    };
    const next = this.writeQueue.then(run);
    // 让队列在本轮失败后还能继续接收后续写入，但调用者仍能看到本次错误。
    this.writeQueue = next.catch(() => {});
    return next;
  }
}
