import { AppError } from './constants.js';
import { findLocalRecipe } from './recipes.js';
import { AiLookupError, generateRecipeWithAi } from './recipe-ai.js';
import { WebLookupError, fetchWebRecipe } from './recipe-web.js';

const STRATEGIES = new Set(['auto', 'local', 'web', 'ai']);

export class RecipeLookupError extends Error {
  constructor(status, code, message, attempts = []) {
    super(message);
    this.name = 'RecipeLookupError';
    this.status = status;
    this.code = code;
    this.attempts = attempts;
  }
}

/**
 * 做法查询编排：内置菜谱 → 网页抓取 → 已启用的 AI → 给出手动填写建议。
 * 只有成功解析的菜谱才会写回菜品，避免半成品覆盖已有做法。
 */
export class RecipeService {
  constructor({ store, fetchImpl = globalThis.fetch, logger = console, webOptions = {}, aiOptions = {} }) {
    this.store = store;
    this.fetchImpl = fetchImpl;
    this.logger = logger;
    this.webOptions = webOptions;
    this.aiOptions = aiOptions;
  }

  async lookup(dishId, { strategy = 'auto' } = {}) {
    if (!STRATEGIES.has(strategy)) {
      throw new AppError(400, 'INVALID_STRATEGY', '不支持的获取方式，请选择自动、联网或 AI 生成。');
    }
    const dish = this.store.getDish(dishId);
    const targetName = dish.name;
    const attempts = [];

    if (strategy === 'local' || strategy === 'auto') {
      let recipe = null;
      try { recipe = findLocalRecipe(targetName); } catch { recipe = null; }
      if (recipe) return this.finish(dishId, targetName, recipe, 'builtin', attempts);
      attempts.push({ via: 'builtin', ok: false, code: 'NOT_FOUND' });
      if (strategy === 'local') {
        throw new RecipeLookupError(404, 'RECIPE_NOT_FOUND', `内置菜谱里暂时没有「${targetName}」，可以试试联网获取、AI 生成或手动填写。`, attempts);
      }
    }

    if (strategy === 'web' || strategy === 'auto') {
      try {
        const recipe = await fetchWebRecipe(targetName, { fetchImpl: this.fetchImpl, ...this.webOptions });
        return this.finish(dishId, targetName, recipe, 'web', attempts);
      } catch (error) {
        if (!(error instanceof WebLookupError)) {
          this.logger.warn?.('[recipe-web] 未预期的错误', error?.message ?? String(error));
          attempts.push({ via: 'web', ok: false, code: 'WEB_UNAVAILABLE' });
          if (strategy === 'web') {
            throw new RecipeLookupError(502, 'WEB_UNAVAILABLE', '联网获取菜谱时出了点问题，请稍后重试或手动填写。', attempts);
          }
        } else {
          attempts.push({ via: 'web', ok: false, code: error.code });
          if (strategy === 'web') {
            const prefix = error.code === 'WEB_NOT_FOUND' ? '没有找到菜谱：' : '联网获取没有成功：';
            throw new RecipeLookupError(error.code === 'WEB_NOT_FOUND' ? 404 : 502, error.code, `${prefix}${error.message}可以重试，或手动填写菜谱。`, attempts);
          }
        }
      }
    }

    if (strategy === 'ai' || strategy === 'auto') {
      const ai = this.store.getEffectiveAi();
      if (!ai.enabled) {
        if (strategy === 'ai') {
          throw new RecipeLookupError(409, 'AI_NOT_CONFIGURED', 'AI 生成还没有启用。请到「偏好设置」里填写接口地址、模型和 API Key，并打开 AI 开关。', attempts);
        }
        // 自动模式下这只是可选项，未配置不是错误。
      } else {
        try {
          const recipe = await generateRecipeWithAi(targetName, { ...ai, fetchImpl: this.fetchImpl, ...this.aiOptions });
          return this.finish(dishId, targetName, recipe, 'ai', attempts);
        } catch (error) {
          if (error instanceof AiLookupError) {
            attempts.push({ via: 'ai', ok: false, code: error.code });
            if (strategy === 'ai') {
              throw new RecipeLookupError(502, error.code, `AI 生成没有成功：${error.message}`, attempts);
            }
          } else {
            this.logger.warn?.('[recipe-ai] 未预期的错误', error?.message ?? String(error));
            attempts.push({ via: 'ai', ok: false, code: 'AI_UNAVAILABLE' });
            if (strategy === 'ai') {
              throw new RecipeLookupError(502, 'AI_UNAVAILABLE', 'AI 生成时出了点问题，请稍后重试或手动填写。', attempts);
            }
          }
        }
      }
    }

    const aiEnabled = this.store.getEffectiveAi().enabled;
    const webFailure = attempts.find((item) => item.via === 'web' && !item.ok);
    let message;
    if (webFailure?.code === 'WEB_NOT_FOUND') {
      message = aiEnabled
        ? `没有找到「${targetName}」的网页菜谱，AI 这次也没能生成成功。可以重试，或手动填写菜谱。`
        : `没有找到「${targetName}」的现成菜谱。可以稍后重试，在设置里启用 AI 生成，或手动填写。`;
    } else if (webFailure?.code === 'WEB_UNAVAILABLE') {
      message = aiEnabled
        ? `「${targetName}」的联网获取和 AI 生成这次都没有成功，请稍后重试或手动填写。`
        : `「${targetName}」的联网获取暂时不可用。可以稍后重试，在设置里启用 AI 生成，或手动填写。`;
    } else {
      message = `没有找到「${targetName}」的内置菜谱。可以试试其他获取方式，或手动填写。`;
    }
    throw new RecipeLookupError(404, 'RECIPE_NOT_FOUND', message, attempts);
  }

  async finish(dishId, targetName, recipe, via, attempts) {
    let current;
    try {
      current = this.store.getDish(dishId);
    } catch (error) {
      if (error instanceof AppError) {
        throw new RecipeLookupError(404, 'DISH_NOT_FOUND', '这道菜已经被删除了，新找到的做法不会再保存。', attempts);
      }
      throw error;
    }
    if (current.name !== targetName) {
      throw new RecipeLookupError(409, 'DISH_CHANGED', '菜名刚刚被修改过，旧的做法没有保存。请重新获取。', attempts);
    }
    const dish = await this.store.setRecipe(dishId, recipe);
    attempts.push({ via, ok: true });
    return { dish, via, attempts, state: this.store.getPublicState() };
  }
}

