import { icon } from './icons.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ESC[char]);
const CAT_CLASS = { 荤菜: 'huncai', 素菜: 'sucai', 汤羹: 'tanggeng', 主食: 'zhushi', 凉菜: 'liangcai', 其他: 'qita' };
const catClass = (category) => `tone-${CAT_CLASS[category] || 'qita'}`;
const SOURCE_LABEL = { builtin: '内置菜谱', web: '网页做法', ai: 'AI 生成', manual: '亲手记录' };
const SOURCE_SHORT = { builtin: '内置菜谱', web: '来自网页', ai: 'AI 生成', manual: '亲手记录' };
const VIA_LABEL = { builtin: '内置菜谱', web: '网页搜索', ai: 'AI 生成' };
const VIEW_TITLES = { today: '食单 · 今天吃点什么？', library: '我的菜库 · 食单', settings: '偏好设置 · 食单' };
const QUOTES = ['好好吃饭，是今天最具体的小幸福。', '一餐一饭，把日子过得有滋有味。', '想不出吃什么的时候，就交给食单。', '厨房里的烟火气，最抚凡人心。', '今天的胃口，值得被认真对待。'];
const VALID_VIEWS = new Set(['today', 'library', 'settings']);
const initialView = () => (VALID_VIEWS.has(location.hash.slice(1)) ? location.hash.slice(1) : 'today');

const state = {
  data: null,
  view: initialView(),
  filter: '全部',
  query: '',
  pending: new Set(),
  recipeErrors: new Map(),
  refreshing: false,
  loadingDemo: false,
  drawer: null,
  confirmDish: null,
  prepared: new Set(),
  publicDemo: false,
};

function dishById(id) { return state.data?.dishes.find((dish) => dish.id === id) || null; }
function toastIcon(type) { return icon(type === 'success' ? 'check' : type === 'error' ? 'alert' : 'info'); }

function showToast(message, type = 'info') {
  const stack = $('#toastStack');
  if (!stack) return;
  while (stack.children.length >= 3) stack.firstElementChild.remove();
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.innerHTML = `${toastIcon(type)}<span class="toast-text">${esc(message)}</span>`;
  stack.append(toast);
  window.setTimeout(() => {
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 260);
  }, type === 'error' ? 5600 : 3600);
}

async function api(path, { method = 'GET', body } = {}) {
  const options = { method, headers: { Accept: 'application/json' } };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    const error = new Error('连不上食单的本地服务。请确认启动窗口还开着，然后重试。');
    error.code = 'NETWORK_ERROR';
    throw error;
  }
  let payload = null;
  try { payload = await response.json(); } catch { /* 非 JSON 响应按失败处理 */ }
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `请求没有成功（${response.status}），请稍后再试。`);
    error.code = payload?.error?.code || 'REQUEST_FAILED';
    error.attempts = Array.isArray(payload?.attempts) ? payload.attempts : [];
    error.status = response.status;
    throw error;
  }
  if (!payload) throw new Error('服务返回了无法识别的内容，请刷新页面重试。');
  return payload;
}

function formatLongDate(iso) {
  const date = new Date(`${iso}T12:00:00+08:00`);
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', weekday: 'long' }).format(date);
}
function formatShortDate(iso) {
  const date = new Date(`${iso}T12:00:00+08:00`);
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' }).format(date);
}
function formatWeekday(iso) {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'short' }).format(new Date(`${iso}T12:00:00+08:00`));
}
function daysAgo(today, date) {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000);
}
function relativeDay(today, date) {
  const diff = daysAgo(today, date);
  if (diff === 1) return '昨天';
  if (diff === 2) return '前天';
  return `${diff} 天前`;
}
function formatFetched(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function updateChrome() {
  const data = state.data;
  if (!data) return;
  document.title = VIEW_TITLES[state.view] || VIEW_TITLES.today;
  $$('.main-nav a').forEach((link) => {
    if (link.dataset.nav === state.view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const count = $('#navCount');
  if (count) { count.textContent = data.dishes.length ? String(data.dishes.length) : ''; count.title = `菜库共 ${data.dishes.length} 道菜`; }
  const headerDate = $('#headerDate');
  if (headerDate) { headerDate.textContent = formatLongDate(data.today); headerDate.setAttribute('aria-label', `今天是 ${formatLongDate(data.today)}`); }
}

function applyState(next, { rerender = true } = {}) {
  if (!next) return;
  state.data = next;
  if (state.query && state.view === 'library') { /* 搜索词保留在当前页面 */ }
  updateChrome();
  if (rerender) render();
}

// ---------------------------------------------------------------------------
// 做法拼图
// ---------------------------------------------------------------------------
function prepKey(name) { return String(name || '').trim().replace(/\s+/g, '').toLowerCase(); }
function buildPrepList() {
  const map = new Map();
  for (const id of state.data?.daily?.dishIds || []) {
    const recipe = dishById(id)?.recipe;
    if (!recipe) continue;
    for (const ingredient of recipe.ingredients || []) {
      const name = String(ingredient.name || '').trim();
      if (!name) continue;
      const key = prepKey(name);
      if (!map.has(key)) map.set(key, { key, name, amounts: [], count: 0 });
      const entry = map.get(key);
      entry.count += 1;
      const amount = String(ingredient.amount || '').trim();
      if (amount && amount !== '适量' && !entry.amounts.includes(amount)) entry.amounts.push(amount);
    }
  }
  return [...map.values()];
}
function prepStorageKey() { return `shidan:prep:${state.data?.today || ''}`; }
function loadPrepared() {
  state.prepared = new Set();
  try {
    const raw = JSON.parse(localStorage.getItem(prepStorageKey()) || '[]');
    if (Array.isArray(raw)) state.prepared = new Set(raw.filter((item) => typeof item === 'string'));
  } catch { /* 忽略损坏的本地备菜状态 */ }
}
function savePrepared() {
  try { localStorage.setItem(prepStorageKey(), JSON.stringify([...state.prepared])); } catch { /* 禁用存储时不影响使用 */ }
}

// ---------------------------------------------------------------------------
// 视图：今日菜单
// ---------------------------------------------------------------------------
function plateSvg() {
  return `<svg class="plate-svg" viewBox="0 0 320 214" role="img" aria-label="一只盛着饭菜的餐盘插画">
    <defs>
      <radialGradient id="plateRim" cx="38%" cy="28%" r="78%"><stop offset="0" stop-color="#fffaf0"/><stop offset=".64" stop-color="#f1e4cf"/><stop offset="1" stop-color="#dbc6a8"/></radialGradient>
      <radialGradient id="plateWell" cx="42%" cy="36%" r="76%"><stop offset="0" stop-color="#fffdf8"/><stop offset="1" stop-color="#f3e7d5"/></radialGradient>
      <linearGradient id="salmon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6986c"/><stop offset="1" stop-color="#c35d3d"/></linearGradient>
    </defs>
    <ellipse cx="160" cy="199" rx="104" ry="12" fill="#071b12" opacity=".42"/>
    <g opacity=".54" stroke="#e7cfaa" stroke-width="3" stroke-linecap="round" fill="none">
      <path d="M35 70v30M42 70v30M49 70v30M35 84c0 15 14 17 14 1M42 100v70"/>
      <path d="M284 66c7 10 10 19 9 29-1 7-8 8-12 1l-2-8v82"/><path d="M282 66c2 8 3 16 3 24"/>
    </g>
    <g transform="rotate(-7 160 108)">
      <circle cx="160" cy="108" r="88" fill="#c59f70" opacity=".25"/>
      <circle cx="160" cy="108" r="85" fill="url(#plateRim)" stroke="#f8efdd" stroke-width="1.4"/>
      <circle cx="160" cy="108" r="72" fill="none" stroke="#d3bea0" stroke-width="1" opacity=".75"/>
      <circle cx="160" cy="108" r="65" fill="url(#plateWell)" stroke="#e9d8be" stroke-width="1.2"/>
      <path d="M109 121c15-23 39-34 82-28 13 2 21 9 17 24-5 19-38 34-67 26-21-6-37-11-32-22Z" fill="#b94e32" opacity=".18"/>
      <path d="M117 95c16-20 38-28 62-19 12 5 18 14 13 27-5 15-24 22-43 18-20-3-39-10-32-26Z" fill="url(#salmon)" stroke="#aa4c30" stroke-width="1.3"/>
      <path d="M139 76c7 9 1 30-4 41M154 76c8 10 2 31-3 41M169 79c7 9 2 27-3 37" fill="none" stroke="#f9d4b2" stroke-width="3.2" stroke-linecap="round" opacity=".75"/>
      <path d="M184 107c6-2 13 2 16 7-7 4-15 1-18-5Z" fill="#6c8c5d"/>
      <path d="M111 119c7-8 20-5 24 3-7 7-17 7-23 3Z" fill="#567a59"/>
      <path d="M198 119c5-8 17-9 22-4-2 9-11 15-19 11Z" fill="#d9a750"/>
      <circle cx="207" cy="125" r="8" fill="#f1cd82" opacity=".86"/>
      <circle cx="201" cy="93" r="11" fill="#fff7e7" stroke="#ead8be" stroke-width="1.3"/>
      <circle cx="198" cy="90" r="3" fill="#fffdf8"/><circle cx="205" cy="95" r="2" fill="#f2dfc3"/>
      <circle cx="125" cy="132" r="3.8" fill="#d8a44e"/><circle cx="135" cy="137" r="2.8" fill="#c96748"/><circle cx="186" cy="135" r="3.2" fill="#c96748"/><circle cx="176" cy="139" r="2.4" fill="#d8a44e"/>
      <path d="M145 121c6 3 10 2 15-1M158 130c4 2 8 2 11 0" fill="none" stroke="#5e8057" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M122 58h.01M214 156h.01" stroke="#ead6b8" stroke-width="3" stroke-linecap="round"/>
    </g>
    <g fill="none" stroke="#ecc486" stroke-width="1.3" stroke-linecap="round" opacity=".74">
      <path d="M268 32v12M262 38h12"/><circle cx="58" cy="168" r="2"/><path d="M242 166h.01M84 47h.01"/>
    </g>
  </svg>`;
}

function sourceBadge(recipe) {
  const type = recipe.source?.type || 'manual';
  return `<span class="source-pill source-${esc(type)}"><i class="source-dot"></i>${esc(SOURCE_SHORT[type] || '已收录')}</span>`;
}

function todayEmptyBoard() {
  return `<section class="paper-card empty-board" aria-labelledby="emptyTitle">
    <div class="empty-illustration" aria-hidden="true">${icon('bowl')}</div>
    <h2 id="emptyTitle">菜库还是空的</h2>
    <p>把爱吃的、想尝试的菜都收进来。食单每天会从你的菜单库里，随机搭配一桌当季好味。</p>
    <div class="empty-actions">
      <button type="button" class="btn btn-primary btn-lg" data-action="add-dish">${icon('plus')}添第一道菜</button>
      <button type="button" class="btn btn-ghost btn-lg" data-action="load-demo" ${state.loadingDemo ? 'disabled' : ''}>${state.loadingDemo ? '<span class="spinner"></span>正在准备…' : '先载入 12 道示例菜'}</button>
    </div>
  </section>`;
}

function todayView() {
  const data = state.data;
  const dishes = data.daily.dishIds.map(dishById).filter(Boolean);
  const todayText = formatLongDate(data.today);
  const quote = QUOTES[data.today.split('-').reduce((sum, part) => sum + Number(part), 0) % QUOTES.length];
  const head = `<header class="page-head today-head">
    <div class="head-copy">
      <p class="eyebrow">TODAY'S TABLE · 今日食单</p>
      <h1 class="hero-title">今天，吃点<span class="accent">什么</span>好？</h1>
      <p class="lede">从你的菜库里，挑一桌刚刚好的味道。<strong>不用纠结，今天只管好好吃饭。</strong></p>
      <div class="hero-sub"><span class="date-chip">${icon('calendar')}${esc(todayText)}</span><span class="hero-quote">${esc(quote)}</span></div>
    </div>
    ${data.dishes.length ? `<div class="today-actions"><button type="button" class="btn btn-refresh btn-lg" data-action="refresh" ${state.refreshing ? 'disabled' : ''}>${state.refreshing ? '<span class="spinner"></span>正在换一桌…' : `${icon('refresh')}换一桌`}</button></div>` : ''}
  </header>`;
  if (!data.dishes.length) return `<div class="view-enter">${head}${todayEmptyBoard()}</div>`;

  if (!dishes.length) {
    return `<div class="view-enter">${head}<section class="paper-card empty-board">
      <div class="empty-illustration" aria-hidden="true">${icon('cook')}</div><h2>今天的菜单还没排好</h2>
      <p>菜库里已经有菜了，点一下重新搭配，让食单为你安排今天的一桌。</p>
      <div class="empty-actions"><button type="button" class="btn btn-primary btn-lg" data-action="refresh">${icon('refresh')}生成今日菜单</button></div>
    </section></div>`;
  }

  const balanced = Boolean(data.settings.balance);
  const recipeCount = dishes.filter((dish) => dish.recipe).length;
  const totalTime = dishes.reduce((sum, dish) => sum + (Number(dish.recipe?.timeMin) || 0), 0);
  const rows = dishes.map((dish, index) => {
    const recipe = dish.recipe;
    const pending = state.pending.has(dish.id);
    const error = state.recipeErrors.get(dish.id);
    let button;
    if (recipe) button = `<button type="button" class="dish-cta" data-action="open-recipe" data-id="${esc(dish.id)}" aria-label="查看${esc(dish.name)}的做法">看做法${icon('arrowUpRight')}</button>`;
    else if (pending) button = `<button type="button" class="dish-cta is-loading" disabled aria-label="${esc(dish.name)}的做法正在查找"><span class="spinner"></span>正在找做法…</button>`;
    else button = `<button type="button" class="dish-cta is-missing" data-action="open-recipe" data-id="${esc(dish.id)}" aria-label="${error ? '重试查找' : '查找'}${esc(dish.name)}的做法">${icon('sparkles')}${error ? '重试做法' : '查找做法'}</button>`;
    const metaTime = recipe?.timeMin ? `<span class="meta-time">${icon('clock')}${esc(recipe.timeMin)} 分钟</span>` : '';
    const summary = recipe ? (recipe.summary || '做法已经备好，点开看看今天这道菜怎么做。') : (error ? '这次没有找到合适的做法，可以重试、启用 AI，或者亲手写下你的做法。' : '做法还在路上。点一下，让食单去翻翻菜谱。');
    return `<article class="dish-row">
      <span class="dish-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
      <div class="dish-info">
        <div class="dish-meta"><span class="cat-label ${catClass(dish.category)}"><i class="cat-dot"></i> ${esc(dish.category)}</span>${recipe?.difficulty ? `<span class="mini-dot"></span><span>${esc(recipe.difficulty)}</span>` : ''}${metaTime ? `<span class="mini-dot"></span>${metaTime}` : ''}</div>
        <h3>${esc(dish.name)}</h3>
        <p class="dish-desc ${recipe ? '' : 'is-muted'}">${esc(summary)}</p>
      </div>
      ${button}
    </article>`;
  }).join('');

  const prepList = buildPrepList();
  const doneCount = prepList.filter((item) => state.prepared.has(item.key)).length;
  const pct = prepList.length ? Math.round((doneCount / prepList.length) * 100) : 0;
  const prepItems = prepList.map((item) => {
    const key = esc(item.key);
    const name = esc(item.name);
    const done = state.prepared.has(item.key);
    const amounts = item.amounts.length ? item.amounts.join(' + ') : '适量';
    return `<li><button type="button" class="prep-item ${done ? 'is-done' : ''}" data-action="toggle-prep" data-key="${key}" aria-pressed="${done}" aria-label="${name}，${esc(amounts)}${done ? '，已备好' : ''}">
      <span class="prep-check" aria-hidden="true">${icon('check')}</span><span class="prep-name">${name}</span>${item.count > 1 ? `<span class="prep-times">×${item.count} 道</span>` : ''}<span class="prep-amount">${esc(amounts)}</span>
    </button></li>`;
  }).join('');

  const missingCount = recipeCount < dishes.length ? dishes.length - recipeCount : 0;
  const noteTitle = missingCount ? '还有几道菜缺做法' : '好好吃饭，慢慢生活';
  const noteCopy = missingCount ? `点开${missingCount > 1 ? '标着“查找做法”的菜' : '标着“查找做法”的菜'}，可以自动搜索或亲手填写。把做法补齐，下次下厨就更从容。` : '做法里的小贴士也值得看一眼；口味咸淡，按自家的喜好来。备好料，就可以从容开火了。';
  const serveText = `${data.settings.servings} 人份的小餐桌`;

  const history = data.history.filter((entry) => entry.date < data.today).slice(0, 3);
  const historyHtml = history.length ? `<section class="history-section" aria-labelledby="historyTitle">
    <div class="history-head"><h2 id="historyTitle">最近上桌<small>RECENTLY SERVED</small></h2><span>看看前些天，都吃了些什么</span></div>
    <div class="history-grid">${history.map((entry) => {
      const names = entry.dishIds.map((id) => dishById(id)?.name).filter(Boolean);
      return `<article class="history-card"><div class="history-date">${esc(formatShortDate(entry.date))} ${esc(formatWeekday(entry.date))}<span>${esc(relativeDay(data.today, entry.date))}</span></div><p class="history-dishes">${names.length ? names.map(esc).join(' · ') : '那些菜已经不在菜库里了'}</p></article>`;
    }).join('')}</div>
  </section>` : '';

  return `<div class="view-enter">
    ${head}
    <div class="today-layout">
      <div class="today-main">
        <section class="paper-card menu-board" aria-labelledby="boardTitle">
          <div class="board-head">
            <div class="board-heading"><span class="board-seal" aria-hidden="true">${icon('cook')}</span><div class="board-title"><h2 id="boardTitle">今日菜单</h2><p>TODAY'S MENU</p></div></div>
            <div class="board-chips"><span class="meta-chip chip-accent">${icon('sparkles')}${dishes.length} 道 · ${esc(serveText)}</span><span class="meta-chip">${esc(balanced ? '荤素均衡' : '随心搭配')}</span></div>
          </div>
          <div class="menu-list">${rows}</div>
          <div class="board-foot"><p>${icon('bulb')}<span>${esc(balanced ? '按菜类均衡搭配' : '完全随机搭配')}${data.settings.avoidRecentDays > 0 ? `，尽量避开最近 ${data.settings.avoidRecentDays} 天吃过的菜。` : '，不刻意避开最近吃过的菜。'}不合口味就换一桌。</span></p><button type="button" class="link-btn" data-action="copy-dishes">${icon('copy')}复制今日菜名</button></div>
        </section>
        <section class="paper-card prep-card" aria-labelledby="prepTitle">
          <div class="prep-head"><div class="prep-title-row"><span class="prep-icon" aria-hidden="true">${icon('leaf')}</span><div class="prep-title"><h2 id="prepTitle">今日备菜清单</h2><p>SHOPPING LIST</p></div></div><div class="prep-count" aria-live="polite"><strong>${doneCount}</strong> / ${prepList.length} 已备好</div></div>
          <div class="prep-track" role="progressbar" aria-label="备菜进度" aria-valuemin="0" aria-valuemax="${prepList.length}" aria-valuenow="${doneCount}"><span style="width:${pct}%"></span></div>
          ${prepList.length ? `<ul class="prep-list">${prepItems}</ul>` : '<p class="prep-empty">把做法补全后，这里会按菜谱汇总今天要准备的食材，还能边买边勾选。</p>'}
        </section>
      </div>
      <aside class="today-side" aria-label="今日餐桌">
        <section class="table-card" aria-label="今日搭配概览">
          <div class="table-top"><p class="table-eyebrow">A TABLE FOR YOU<span>为你备好的一桌</span></p><span class="table-seal" aria-hidden="true">今日<br>食单</span></div>
          <div class="plate-wrap">${plateSvg()}</div>
          <div class="table-copy"><h2>一桌<em>刚刚好</em></h2><p>${esc(`今天为你挑了 ${dishes.length} 道${balanced ? '荤素相宜的' : '喜欢的'}味道，${serveText}。别想太多，趁热吃就是正经事。`)}</p></div>
          <div class="table-stats">
            <div class="table-stat"><strong>${dishes.length} 道</strong><span>今日推荐</span></div>
            <div class="table-stat"><strong>${totalTime > 0 ? `${totalTime} 分钟` : '慢慢做'}</strong><span>菜谱合计用时</span></div>
            <div class="table-stat"><strong>${balanced ? '均衡' : '随心'}</strong><span>搭配方式</span></div>
          </div>
        </section>
        <div class="kitchen-note"><span class="note-mark" aria-hidden="true">${icon('flame')}</span><div><strong>${esc(noteTitle)}</strong><p>${esc(noteCopy)}</p></div></div>
      </aside>
    </div>
    ${historyHtml}
  </div>`;
}

// ---------------------------------------------------------------------------
// 视图：我的菜库
// ---------------------------------------------------------------------------
function filteredDishes() {
  const query = state.query.trim().toLowerCase();
  return state.data.dishes.filter((dish) => {
    if (state.filter !== '全部' && dish.category !== state.filter) return false;
    if (!query) return true;
    const haystack = [dish.name, dish.category, dish.recipe?.summary || '', ...(dish.recipe?.ingredients || []).map((item) => item.name)].join(' ').toLowerCase();
    return haystack.includes(query);
  });
}

function libraryCard(dish) {
  const recipe = dish.recipe;
  const pending = state.pending.has(dish.id);
  const error = state.recipeErrors.get(dish.id);
  const type = recipe?.source?.type || 'manual';
  let pill;
  if (recipe) pill = `<span class="source-pill source-${esc(type)}"><i class="source-dot"></i>${esc(SOURCE_LABEL[type] || '已收录')}</span>`;
  else if (pending) pill = '<span class="source-pill source-pending"><i class="source-dot"></i>正在查找做法…</span>';
  else if (error) pill = '<span class="source-pill source-error"><i class="source-dot"></i>查找未成功</span>';
  else pill = '<span class="source-pill source-missing"><i class="source-dot"></i>待补充做法</span>';

  const summary = recipe
    ? (recipe.summary || '做法已经备好，点开看看怎么做。')
    : (pending ? '正在按菜名查找做法，内置菜谱、公开网页都会翻一翻，稍等片刻。' : error ? '这次没有找到合适的做法。可以重新查找，或者亲手记录你的独门做法。' : '还没有做法。让食单按菜名去查找，或者亲手写下你的做法。');
  const chips = recipe?.ingredients?.slice(0, 6).map((item) => `<li class="ingredient-chip">${esc(item.name)}</li>`).join('') || '';
  let meta;
  if (recipe) {
    const parts = [];
    if (recipe.timeMin) parts.push(`<span class="meta-item">${icon('clock')}${esc(recipe.timeMin)} 分钟</span>`);
    if (recipe.difficulty) parts.push(`<span class="meta-item">${icon('flame')}${esc(recipe.difficulty)}</span>`);
    if (recipe.ingredients?.length) parts.push(`<span class="meta-item">${icon('leaf')}${recipe.ingredients.length} 种食材</span>`);
    meta = parts.join('');
  } else if (pending) meta = `<span class="meta-item">${icon('search')}正在努力寻找做法…</span>`;
  else meta = `<span class="meta-item meta-warn">${icon('alert')}做法暂缺，可以自动查找或亲手写</span>`;

  let primary;
  if (recipe) primary = `<button type="button" class="btn btn-card" data-action="open-recipe" data-id="${esc(dish.id)}">${icon('book')}看做法</button>`;
  else if (pending) primary = `<button type="button" class="btn btn-card" disabled><span class="spinner"></span>查找中…</button>`;
  else if (error) primary = `<button type="button" class="btn btn-card is-retry" data-action="open-recipe" data-id="${esc(dish.id)}">${icon('refresh')}重新查找</button>`;
  else primary = `<button type="button" class="btn btn-card is-missing" data-action="open-recipe" data-id="${esc(dish.id)}">${icon('sparkles')}获取做法</button>`;

  return `<article class="recipe-card ${pending ? 'is-pending' : ''}" data-dish-id="${esc(dish.id)}">
    <div class="card-top"><span class="category-tag ${catClass(dish.category)}"><i class="cat-dot"></i>${esc(dish.category)}</span>${pill}</div>
    <div class="card-body"><h3>${esc(dish.name)}</h3><p class="card-summary ${recipe ? '' : 'is-muted'}">${esc(summary)}</p>${chips ? `<ul class="card-ingredients" aria-label="主要食材">${chips}</ul>` : ''}</div>
    <div class="card-divider"></div>
    <div class="card-meta">${meta}</div>
    <div class="card-actions">${primary}
      <button type="button" class="icon-btn" data-action="edit-dish" data-id="${esc(dish.id)}" aria-label="编辑${esc(dish.name)}" title="编辑菜品">${icon('edit')}</button>
      <button type="button" class="icon-btn danger" data-action="delete-dish" data-id="${esc(dish.id)}" aria-label="删除${esc(dish.name)}" title="删除菜品">${icon('trash')}</button>
    </div>
  </article>`;
}

function libraryResultsHtml() {
  const dishes = filteredDishes();
  if (!dishes.length) return `<div class="empty-library"><div class="empty-illustration" aria-hidden="true">${icon('search')}</div><h2>没找到这道菜</h2><p>换个关键词，或者清除筛选看看整个菜库。</p><div class="empty-actions"><button type="button" class="btn btn-ghost" data-action="clear-filters">清除筛选</button></div></div>`;
  return dishes.map(libraryCard).join('');
}
function libraryResultText() {
  const total = state.data.dishes.length;
  const count = filteredDishes().length;
  const filtered = state.filter !== '全部' || state.query.trim();
  return filtered ? `找到 <strong>${count}</strong> 道菜 · 菜库共 ${total} 道` : `菜库里共有 <strong>${total}</strong> 道菜`;
}
function refreshLibraryResults() {
  const grid = $('#libraryGrid');
  if (!grid) return;
  grid.innerHTML = libraryResultsHtml();
  const result = $('#libraryResultText');
  if (result) result.innerHTML = `菜库共 <strong>${state.data.dishes.length}</strong> 道菜`;
  const summary = $('#libraryResultCount');
  if (summary) summary.innerHTML = libraryResultText();
  const clear = $('#searchClear');
  if (clear) clear.hidden = !state.query;
}

function libraryView() {
  const data = state.data;
  const head = `<header class="page-head library-head"><div class="head-copy"><p class="eyebrow">MY COOKBOOK · 我的菜库</p><h1 class="hero-title">把喜欢的味道，<span class="accent">收进</span>菜库。</h1><p class="lede">自己添加和管理菜品，想吃什么就收什么。<strong>做法可以自动查找，也可以亲手记录。</strong></p></div>${data.dishes.length ? `<button type="button" class="btn btn-primary btn-lg" data-action="add-dish">${icon('plus')}添加菜品</button>` : ''}</header>`;
  if (!data.dishes.length) {
    return `<div class="view-enter">${head}<section class="paper-card library-empty-page">
      <div class="empty-illustration" aria-hidden="true">${icon('bowl')}</div><h2>这本菜单，等你来写</h2>
      <p>先添几道自己爱吃的菜，或者载入示例菜谱感受一下。食单会按菜名查找做法，每天再从里面搭出一桌。</p>
      <div class="empty-actions"><button type="button" class="btn btn-primary btn-lg" data-action="add-dish">${icon('plus')}添加第一道菜</button><button type="button" class="btn btn-ghost btn-lg" data-action="load-demo" ${state.loadingDemo ? 'disabled' : ''}>${state.loadingDemo ? '<span class="spinner"></span>正在准备…' : '载入 12 道示例菜'}</button></div>
    </section></div>`;
  }
  const counts = Object.fromEntries(data.categories.map((category) => [category, data.dishes.filter((dish) => dish.category === category).length]));
  const filters = ['全部', ...data.categories].map((category) => `<button type="button" class="filter-chip ${state.filter === category ? 'is-active' : ''}" data-action="filter" data-filter="${esc(category)}" aria-pressed="${state.filter === category}">${esc(category)}<span class="filter-count">${category === '全部' ? data.dishes.length : counts[category]}</span></button>`).join('');
  const selectedCount = filteredDishes().length;
  return `<div class="view-enter">
    ${head}
    <div class="library-toolbar">
      <div class="search-box">${icon('search')}<input id="librarySearch" type="search" placeholder="搜菜名、分类或食材…" aria-label="在菜库中搜索" autocomplete="off" value="${esc(state.query)}"><button type="button" class="search-clear" id="searchClear" data-action="clear-search" aria-label="清空搜索" ${state.query ? '' : 'hidden'}>${icon('x')}</button></div>
      <div class="filter-chips" role="group" aria-label="按分类筛选">${filters}</div>
    </div>
    <p class="library-result"><span id="libraryResultCount">${libraryResultText()}</span><span class="result-hint">${icon('sliders')}每日份数等搭配偏好，可在「偏好设置」里调整</span></p>
    <div class="library-grid" id="libraryGrid">${selectedCount ? filteredDishes().map(libraryCard).join('') : libraryResultsHtml()}</div>
  </div>`;
}

// ---------------------------------------------------------------------------
// 视图：偏好设置
// ---------------------------------------------------------------------------
function settingsView() {
  const data = state.data;
  const settings = data.settings;
  const ai = settings.ai;
  const countOptions = data.allowedCounts.map((count) => `<label class="choice-option"><input type="radio" name="servings" value="${count}" ${count === settings.servings ? 'checked' : ''}><span>${count} 道</span></label>`).join('');
  const avoidLabels = { 0: '不避开', 3: '避开 3 天', 7: '避开 7 天' };
  const avoidOptions = data.allowedAvoidDays.map((days) => `<label class="choice-option"><input type="radio" name="avoidRecentDays" value="${days}" ${days === settings.avoidRecentDays ? 'checked' : ''}><span>${avoidLabels[days] || `避开 ${days} 天`}</span></label>`).join('');
  const disabled = ai.enabled && !state.publicDemo ? '' : 'disabled';
  const keyPlaceholder = ai.storedKey && ai.envKey ? '已保存 Key；也可用环境变量，输入新 Key 可替换' : ai.storedKey ? '已保存，留空表示不修改' : ai.envKey ? '正在使用环境变量 MENU_AI_API_KEY' : 'sk-… 你的 API Key';
  let aiStatus;
  if (state.publicDemo) aiStatus = '<div class="ai-status"><i class="status-dot"></i><strong>公开体验版不开放 AI 连接设置</strong><span>内置菜谱和网页查找都可以正常使用；下载到本机后，可以接入自己的 OpenAI 兼容模型。</span></div>';
  else if (ai.enabled && ai.ready) aiStatus = `<div class="ai-status is-ready"><i class="status-dot"></i><strong>AI 已就绪</strong><span>自动获取时，若内置和网页都没有找到做法，会请 ${esc(ai.effectiveModel || 'AI')} 来生成。</span></div>`;
  else if (ai.enabled) aiStatus = '<div class="ai-status is-warn"><i class="status-dot"></i><strong>还差 API Key</strong><span>已打开 AI 生成，但还没有可用的 API Key。请填写后保存，或使用环境变量。</span></div>';
  else aiStatus = '<div class="ai-status"><i class="status-dot"></i><strong>AI 生成未开启</strong><span>目前只会使用内置菜谱和网页查找。开启后，可把 AI 作为最后的备选。</span></div>';

  const avoidPreview = settings.avoidRecentDays > 0 ? `换一桌时，会尽量避开最近 ${settings.avoidRecentDays} 天吃过的菜；如果菜库不够选，就放宽范围，不让你没菜可选。` : '不刻意避开最近吃过的菜，每次换一桌都相当于重新随机，喜欢的味道也可能再次上桌。';
  const balancePreview = settings.balance ? '每日按菜类均衡搭配：有荤有素，份数多时还会安排汤羹或主食。菜库里某一类不够时，会从其余菜品里补齐。' : '每日从菜库中完全随机抽取，不限定荤素或菜类，全凭当天的心情与胃口。';
  return `<div class="view-enter">
    <header class="page-head settings-head"><div class="head-copy"><p class="eyebrow">PREFERENCES · 偏好设置</p><h1 class="hero-title">把每一桌，调成<span class="accent">喜欢</span>的样子。</h1><p class="lede">告诉食单你的饭量、口味和习惯。<strong>改好保存，明天的菜单会更懂你。</strong></p></div></header>
    <div class="settings-layout">
      <form class="paper-card settings-card" id="settingsForm" novalidate>
        <section class="settings-section" aria-labelledby="dailySettingsTitle">
          <div class="section-heading"><span class="section-icon green" aria-hidden="true">${icon('utensils')}</span><div><h2 id="dailySettingsTitle">每日餐桌</h2><p>决定每天推荐几道菜、怎么搭配。</p></div></div>
          <div class="setting-row first"><div class="setting-copy"><label class="setting-title">每日推荐几道菜</label><p>推荐数量会在 1 到 5 道之间，按你家餐桌的份量来选。</p></div><div class="setting-control"><div class="choice-group" role="radiogroup" aria-label="每日推荐数量">${countOptions}</div></div></div>
          <div class="setting-row"><div class="setting-copy"><span class="setting-title" id="balanceLabel">均衡搭配</span><p>开启后尽量做到有荤有素；关闭后完全随机。菜类不足时会自动补齐。</p></div><div class="setting-control"><label class="switch"><input type="checkbox" id="balanceInput" name="balance" aria-labelledby="balanceLabel" ${settings.balance ? 'checked' : ''}><span class="switch-track"></span></label></div></div>
          <div class="setting-row"><div class="setting-copy"><span class="setting-title" id="avoidLabel">避开最近吃过的菜</span><p>换一桌和新的一天都会参考；近期菜太多或菜库太小时自动放宽。</p></div><div class="setting-control"><div class="choice-group" role="radiogroup" aria-labelledby="avoidLabel">${avoidOptions}</div></div></div>
        </section>
        <section class="settings-section" aria-labelledby="aiSettingsTitle">
          <div class="section-heading"><span class="section-icon" aria-hidden="true">${icon('sparkles')}</span><div><h2 id="aiSettingsTitle">AI 智能生成做法</h2><p>${state.publicDemo ? '公开体验版不开放 AI 连接设置；其余功能均可体验。' : '可选能力。没有配置也能正常使用内置与网页菜谱。'}</p></div></div>
          <div class="setting-row first"><div class="setting-copy"><label class="setting-title" for="aiEnabled">启用 AI 生成</label><p>${state.publicDemo ? '公开体验版固定关闭；下载到本机后即可配置自己的 AI。' : '按菜名生成食材与步骤，仅在自动获取时作为网页查找之后的备选。打开开关并填好连接信息后，记得保存。'}</p></div><div class="setting-control"><label class="switch"><input type="checkbox" id="aiEnabled" name="aiEnabled" ${ai.enabled ? 'checked' : ''} ${state.publicDemo ? 'disabled' : ''}><span class="switch-track"></span></label></div></div>
          <div class="ai-fields">
            <div class="form-field"><label for="aiBaseUrl">接口地址 <span class="optional">OpenAI 兼容</span></label><input id="aiBaseUrl" name="aiBaseUrl" type="url" value="${esc(ai.baseUrl)}" placeholder="https://api.deepseek.com/v1" autocomplete="off" spellcheck="false" ${disabled}><p class="field-help">留空时默认使用 DeepSeek 官方接口地址。</p></div>
            <div class="form-field"><label for="aiModel">模型</label><input id="aiModel" name="aiModel" type="text" value="${esc(ai.model)}" placeholder="deepseek-chat" autocomplete="off" spellcheck="false" ${disabled}><p class="field-help">留空时默认使用 deepseek-chat。</p></div>
            <div class="form-field full"><label for="aiApiKey">API Key ${ai.hasKey ? '<span class="label-hint">已配置</span>' : '<span class="optional">必填才能使用 AI</span>'}</label><input id="aiApiKey" name="aiApiKey" type="password" value="" placeholder="${esc(keyPlaceholder)}" autocomplete="new-password" spellcheck="false" ${disabled}><div class="key-meta"><p class="field-help">${ai.storedKey ? '为了安全，已保存的 Key 不会回显，也不会离开这台电脑。' : ai.envKey ? '当前从环境变量读取 Key；在这里填写的 Key 会保存在本机数据文件里。' : 'Key 只保存在本机 data/menu.json 中，不会显示在页面上。'}</p>${ai.storedKey ? `<label class="clear-key"><input type="checkbox" id="clearApiKey" name="clearApiKey" ${disabled}>清除已保存的 Key</label>` : ''}</div></div>
          </div>
          ${aiStatus}
        </section>
        <p class="form-error" id="settingsError" role="alert" hidden></p>
        <div class="settings-actions"><p>${icon('shield')}<span>${state.publicDemo ? '公开体验版的菜品和偏好由所有访客共享，请不要填写隐私信息。' : '所有菜品与设置只保存在这台电脑，不上传到任何第三方。开启 AI 后，菜名会发送给你配置的模型服务以生成做法。'}</span></p><button type="submit" class="btn btn-primary btn-lg" id="settingsSubmitBtn">${icon('check')}保存设置</button></div>
      </form>
      <aside class="settings-aside">
        <section class="rules-card"><p class="kicker">HOW IT WORKS</p><h2>每天的一桌，<br>交给一点巧思。</h2><p>食单不会替你决定想吃什么，只在需要的时候，给出一桌值得期待的搭配。</p><ol class="rule-list">
          <li><span class="rule-num">01</span><div><strong>今天推荐 ${settings.servings} 道菜</strong><span>取自你的菜库；每天首次打开时，自动安排当日菜单。</span></div></li>
          <li><span class="rule-num">02</span><div><strong>${settings.balance ? '有荤有素，均衡搭配' : '完全随机，随心而选'}</strong><span>${settings.balance ? '按菜类来组合，份数足够时还会加入汤羹或主食。' : '不限定菜类，每一桌都是当天的小惊喜。'}</span></div></li>
          <li><span class="rule-num">03</span><div><strong>${settings.avoidRecentDays > 0 ? `避开最近 ${settings.avoidRecentDays} 天吃过的菜` : '不避开最近吃过的菜'}</strong><span>${settings.avoidRecentDays > 0 ? '在条件允许时优先选新鲜的组合；换一桌也会参考。' : '重复出现也随缘，换一桌会尽量换一组不同的菜。'}</span></div></li>
        </ol></section>
        <div class="aside-note"><h3>${icon('book')}做法从哪来？</h3><p>添菜后先找内置菜谱，再尝试从公开美食网页整理做法；配置 AI 后也会继续生成。都找不到时，你可以随时亲手写下做法，或在卡片上重试。</p></div>
        <div class="aside-note"><h3>${icon('leaf')}放轻松，慢慢吃</h3><p>${esc(avoidPreview)}</p><p style="margin-top:6px">${esc(balancePreview)}</p></div>
      </aside>
    </div>
  </div>`;
}

function render() {
  const view = $('#view');
  if (!view) return;
  if (!state.data) return;
  updateChrome();
  if (state.view === 'library') view.innerHTML = libraryView();
  else if (state.view === 'settings') view.innerHTML = settingsView();
  else view.innerHTML = todayView();
  if (state.publicDemo) {
    view.insertAdjacentHTML('afterbegin', `<div class="demo-banner" role="note">${icon('info')}<p><strong>公开体验版</strong><span>这是访客共享的菜库：所有访客都能增删菜品、调整偏好；AI 连接设置仅本地版可用。</span></p></div>`);
  }
  view.dataset.view = state.view;
}
function renderFatal(message) {
  const view = $('#view');
  if (!view) return;
  view.innerHTML = `<div class="view-enter"><section class="error-page"><div class="empty-illustration" aria-hidden="true">${icon('alert')}</div><h2>食单没能打开</h2><p>${esc(message)}</p><button type="button" class="btn btn-primary" data-action="reload">再试一次</button></section></div>`;
}

// ---------------------------------------------------------------------------
// 做法抽屉
// ---------------------------------------------------------------------------
function drawerTopbar(label, title = '') {
  return `<div class="drawer-topbar"><span class="kicker">${esc(label)}</span><button type="button" class="icon-btn drawer-close" data-action="close-drawer" aria-label="关闭做法">${icon('x')}</button></div>`;
}

function renderDrawer() {
  const dialog = $('#recipeDrawer');
  const content = $('#drawerContent');
  if (!dialog || !content) return;
  const drawer = state.drawer;
  if (!drawer) { content.innerHTML = ''; return; }
  const dish = dishById(drawer.dishId);
  if (!dish) {
    content.innerHTML = `<div class="drawer-hero">${drawerTopbar('RECIPE')}<div class="drawer-hero-copy"><h2 id="drawerTitle">这道菜已经不在菜库里了</h2><p class="drawer-summary">它可能刚刚被删除了。回到菜库，再看看别的拿手菜吧。</p></div></div><div class="drawer-footer"><button type="button" class="btn btn-dark" data-action="close-drawer">收起</button></div>`;
    return;
  }
  const recipe = dish.recipe;
  const pending = state.pending.has(dish.id) && !recipe;
  const error = drawer.error || state.recipeErrors.get(dish.id) || null;
  const loading = !recipe && (pending || drawer.loading);
  if (loading) {
    content.innerHTML = `<div class="drawer-hero">${drawerTopbar('FINDING THE RECIPE')}
      <div class="drawer-loader"><div class="loader-ring" aria-hidden="true">${icon('bowl')}</div>
        <p class="kicker">ONE MOMENT</p><h2 id="drawerTitle">正在为「${esc(dish.name)}」寻找做法…</h2>
        <p>先翻翻内置菜谱，再去公开美食网页里找一找；如果已经开启 AI，还会请它来帮个忙。通常只需要一会儿。</p>
        <div class="loader-paths"><span>内置菜谱</span><i></i><span>网页搜索</span><i></i><span>AI 生成</span></div>
      </div></div>
      <div class="drawer-footer"><span class="drawer-footer-note">菜谱正在赶来</span><button type="button" class="btn btn-ghost" data-action="close-drawer">先收起</button></div>`;
    return;
  }
  if (!recipe) {
    const failure = error || { message: '暂时没有取到这道菜的做法，可以重新查找，或者亲手填写。', attempts: [] };
    const attempts = Array.isArray(failure.attempts) ? failure.attempts.filter((item) => !item.ok) : [];
    const attemptHtml = attempts.length ? `<div class="attempt-line"><span>已尝试</span>${attempts.map((item) => `<span class="attempt-chip">${esc(VIA_LABEL[item.via] || item.via)}</span>`).join('')}</div>` : '';
    const canUseAi = !state.data.settings.ai.ready;
    content.innerHTML = `<div class="drawer-hero">${drawerTopbar('NOT FOUND YET')}
      <div class="drawer-hero-copy"><div class="drawer-tags"><span class="category-tag ${catClass(dish.category)}"><i class="cat-dot"></i>${esc(dish.category)}</span></div><h2 id="drawerTitle">「${esc(dish.name)}」，还差一份做法。</h2><p class="drawer-summary">这次没能自动取到可用的菜谱。可以再试一次，或亲手写下你的独家秘方，它会一直保存在你的菜库里。</p></div></div>
      <div class="drawer-body drawer-error-body"><div class="error-box"><div class="error-mark" aria-hidden="true">${icon('alert')}</div><h3>暂时没找到合适的做法</h3><p>${esc(failure.message)}</p>${attemptHtml}</div>
        <div class="error-actions"><button type="button" class="btn btn-primary" data-action="retry-recipe" data-id="${esc(dish.id)}">${icon('refresh')}再自动找一次</button><button type="button" class="btn btn-ghost" data-action="edit-recipe" data-id="${esc(dish.id)}">${icon('edit')}亲手填写做法</button>${canUseAi ? `<button type="button" class="btn btn-ghost" data-action="goto-settings">${icon('sparkles')}去配置 AI 生成</button>` : ''}</div>
        <div class="error-help"><h4>还可以怎么做？</h4><p>到「偏好设置」填入 AI 接口与 Key，再回来重试；或者选择“亲手填写做法”，把食材与步骤记下来。自动查找到的新做法不会覆盖你已经保存的手写内容。</p></div>
      </div>
      <div class="drawer-footer"><span class="drawer-footer-note">慢慢来，好味道值得等</span><button type="button" class="btn btn-ghost" data-action="close-drawer">收起</button></div>`;
    return;
  }

  const source = recipe.source || { type: 'manual', name: '亲手记录', url: '', fetchedAt: null };
  const type = source.type || 'manual';
  const sourceName = source.name || SOURCE_LABEL[type] || '已收录';
  const safeUrl = typeof source.url === 'string' && /^https?:\/\//i.test(source.url) ? source.url : '';
  const sourceDate = formatFetched(source.fetchedAt);
  let sourceNote = '记录自你的亲手整理，随时可以再编辑。';
  if (type === 'builtin') sourceNote = '来自食单内置菜谱，食材与步骤经过整理。';
  else if (type === 'web') sourceNote = '做法整理自公开美食网页，仅供参考；网页内容可能随时间变化，可点击来源链接回看。';
  else if (type === 'ai') sourceNote = '这份做法由 AI 根据菜名生成，仅供下厨参考；请结合食材实际情况调整火候与调味。';
  const ingredients = (recipe.ingredients || []).map((item) => `<li><span class="ing-name">${esc(item.name)}</span><span class="ing-amount">${esc(item.amount || '适量')}</span></li>`).join('');
  const steps = (recipe.steps || []).map((step, index) => `<li><span class="step-num" aria-hidden="true">${index + 1}</span><p>${esc(step)}</p></li>`).join('');
  const tips = (recipe.tips || []).length ? `<section class="recipe-block" aria-labelledby="tipsHeading"><div class="block-heading"><span class="block-number">03</span><h3 id="tipsHeading">厨房小贴士</h3></div><ul class="tips-box">${recipe.tips.map((tip) => `<li>${esc(tip)}</li>`).join('')}</ul></section>` : '';
  const meta = [];
  if (recipe.timeMin) meta.push(`<span class="meta-item">${icon('clock')}约 ${esc(recipe.timeMin)} 分钟</span>`);
  if (recipe.difficulty) meta.push(`<span class="meta-item">${icon('flame')}${esc(recipe.difficulty)}</span>`);
  meta.push(`<span class="meta-item">${icon('leaf')}${(recipe.ingredients || []).length} 种食材</span><span class="meta-item">${icon('cook')}${(recipe.steps || []).length} 个步骤</span>`);

  content.innerHTML = `<div class="drawer-hero">
      ${drawerTopbar('RECIPE · 做法')}
      <div class="drawer-hero-copy"><div class="drawer-tags"><span class="category-tag ${catClass(dish.category)}"><i class="cat-dot"></i>${esc(dish.category)}</span>${sourceBadge(recipe)}</div>
      <h2 id="drawerTitle">${esc(dish.name)}</h2>${recipe.summary ? `<p class="drawer-summary">${esc(recipe.summary)}</p>` : ''}
      <div class="drawer-meta">${meta.join('')}</div></div>
    </div>
    <div class="drawer-body">
      <section class="recipe-block" aria-labelledby="ingredientsHeading"><div class="block-heading"><span class="block-number">01</span><h3 id="ingredientsHeading">准备食材</h3><span class="block-count">${(recipe.ingredients || []).length} 种</span></div><div class="ingredients-box"><ul class="ingredient-list">${ingredients}</ul></div></section>
      <section class="recipe-block" aria-labelledby="stepsHeading"><div class="block-heading"><span class="block-number">02</span><h3 id="stepsHeading">开始制作</h3><span class="block-count">${(recipe.steps || []).length} 步</span></div><ol class="step-list">${steps}</ol></section>
      ${tips}
      <div class="source-details"><span class="source-caption">做法来源</span><strong>${esc(sourceName)}</strong>${sourceDate ? `<span>· 收录于 ${esc(sourceDate)}</span>` : ''}${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${icon('link')}查看原网页</a>` : ''}<p class="source-note">${esc(sourceNote)}</p></div>
    </div>
    <div class="drawer-footer"><button type="button" class="btn btn-ghost" data-action="close-drawer">收起</button><span class="drawer-footer-note">咸淡由人，火候随心</span><button type="button" class="btn btn-primary" data-action="edit-recipe" data-id="${esc(dish.id)}">${icon('edit')}编辑做法</button></div>`;
}

function openRecipe(id) {
  const dish = dishById(id);
  const dialog = $('#recipeDrawer');
  if (!dish || !dialog) return;
  const error = state.recipeErrors.get(id) || null;
  const needsLookup = !dish.recipe && !error;
  state.drawer = { dishId: id, loading: needsLookup || (state.pending.has(id) && !dish.recipe), error: dish.recipe ? null : error };
  if (!dialog.open) dialog.showModal();
  renderDrawer();
  if (needsLookup && !state.pending.has(id)) startRecipeLookup(id, dish.name, { fromDrawer: true });
}
function closeRecipeDrawer() {
  const dialog = $('#recipeDrawer');
  if (dialog?.open) dialog.close();
  state.drawer = null;
}

async function startRecipeLookup(id, name, { fromDrawer = false } = {}) {
  if (state.pending.has(id)) return;
  const dish = dishById(id);
  if (!dish) return;
  if (dish.recipe) {
    if (fromDrawer && state.drawer?.dishId === id) { state.drawer.loading = false; state.drawer.error = null; renderDrawer(); }
    return;
  }
  state.pending.add(id);
  state.recipeErrors.delete(id);
  if (fromDrawer && state.drawer?.dishId === id) { state.drawer.loading = true; state.drawer.error = null; renderDrawer(); }
  render();
  try {
    const result = await api(`/api/dishes/${encodeURIComponent(id)}/recipe`, { method: 'POST', body: { strategy: 'auto' } });
    state.pending.delete(id);
    applyState(result.state);
    if (dishById(id)) {
      if (state.drawer?.dishId === id) { state.drawer.loading = false; state.drawer.error = null; renderDrawer(); }
      showToast(`「${name}」的做法已经备好。`, 'success');
    }
  } catch (error) {
    state.pending.delete(id);
    if (!dishById(id)) return;
    const failure = { message: error.message || '暂时没有找到这道菜的做法。', attempts: Array.isArray(error.attempts) ? error.attempts : [] };
    state.recipeErrors.set(id, failure);
    render();
    if (state.drawer?.dishId === id) { state.drawer.loading = false; state.drawer.error = failure; renderDrawer(); }
    else if (!fromDrawer) showToast(`「${name}」的做法暂未找到，可重试或亲手填写。`, 'error');
  }
}

function retryRecipe(id) {
  const dish = dishById(id);
  if (!dish) return;
  state.recipeErrors.delete(id);
  state.drawer = { dishId: id, loading: true, error: null };
  if (!$('#recipeDrawer').open) $('#recipeDrawer').showModal();
  renderDrawer();
  render();
  startRecipeLookup(id, dish.name, { fromDrawer: true });
}

// ---------------------------------------------------------------------------
// 对话框：添加 / 编辑菜品
// ---------------------------------------------------------------------------
function openDishDialog(dish = null) {
  const dialog = $('#dishDialog');
  const form = $('#dishForm');
  form.reset();
  hideFormError('dishFormError');
  $('#dishId').value = dish?.id || '';
  $('#dishName').value = dish?.name || '';
  const category = dish?.category || state.data.categories[0] || '荤菜';
  const radio = form.querySelector(`input[name="category"][value="${category}"]`);
  if (radio) radio.checked = true;
  $('#dishDialogKicker').textContent = dish ? 'EDIT A DISH' : 'ADD A DISH';
  $('#dishDialogTitle').textContent = dish ? '把菜名或分类，改一改。' : '添一道新菜';
  $('#dishSubmitBtn').textContent = dish ? '保存修改' : '加入菜库并查找做法';
  $('#dishNameHelp').textContent = dish ? '修改菜名不会自动覆盖已有做法；需要时可以点开做法重新查找。' : '添加后会按菜名自动查找做法：先查内置菜谱，再搜网页；配置 AI 后还会继续智能生成。';
  if (!dialog.open) dialog.showModal();
  window.setTimeout(() => { $('#dishName').focus(); $('#dishName').select(); }, 30);
}
function showFormError(id, message) {
  const p = $(`#${id}`);
  if (!p) return;
  p.textContent = message;
  p.hidden = false;
}
function hideFormError(id) { const p = $(`#${id}`); if (p) { p.hidden = true; p.textContent = ''; } }

async function submitDishForm(event) {
  event.preventDefault();
  if (state.dishSubmitting) return;
  const form = event.currentTarget;
  const id = $('#dishId').value;
  const name = $('#dishName').value.trim().replace(/\s+/g, ' ');
  const category = form.querySelector('input[name="category"]:checked')?.value;
  hideFormError('dishFormError');
  if (!name) { showFormError('dishFormError', '先给这道菜起个名字吧。'); $('#dishName').focus(); return; }
  if (name.length > 30) { showFormError('dishFormError', '菜名最多 30 个字。'); $('#dishName').focus(); return; }
  if (!category) { showFormError('dishFormError', '请选择一个菜品分类。'); return; }
  state.dishSubmitting = true;
  const button = $('#dishSubmitBtn');
  const oldText = button.textContent;
  button.disabled = true; button.innerHTML = `<span class="spinner"></span>${id ? '正在保存…' : '正在加入…'}`;
  try {
    let result;
    if (id) result = await api(`/api/dishes/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name, category } });
    else result = await api('/api/dishes', { method: 'POST', body: { name, category } });
    state.dishSubmitting = false;
    $('#dishDialog').close();
    applyState(result.state);
    if (id) showToast(`「${name}」已更新。`, 'success');
    else {
      showToast(`已把「${name}」加入菜库。`, 'success');
      const added = result.dish || dishById(result.dish?.id);
      if (added && !added.recipe) startRecipeLookup(added.id, added.name);
    }
  } catch (error) {
    state.dishSubmitting = false;
    if (error.code === 'DISH_NOT_FOUND') { state.dishSubmitting = false; $('#dishDialog').close(); if (error.state) applyState(error.state); }
    showFormError('dishFormError', error.message);
  } finally {
    state.dishSubmitting = false;
    button.disabled = false; button.textContent = oldText;
  }
}

function openDeleteConfirm(id) {
  const dish = dishById(id);
  if (!dish) return;
  state.confirmDish = id;
  $('#confirmTitle').textContent = `删除「${dish.name}」？`;
  $('#confirmMessage').textContent = '删除后，它和它的做法都会从你的菜库里移除，今天的菜单也会重新搭配。这道菜已经保存的做法无法恢复。';
  const btn = $('#confirmBtn');
  btn.disabled = false; btn.textContent = '确认删除';
  const dialog = $('#confirmDialog');
  if (!dialog.open) dialog.showModal();
}
async function confirmDelete() {
  const id = state.confirmDish;
  if (!id) return;
  const dish = dishById(id);
  const btn = $('#confirmBtn');
  if (btn.disabled) return;
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>正在删除…';
  try {
    const result = await api(`/api/dishes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    state.pending.delete(id); state.recipeErrors.delete(id);
    if (state.drawer?.dishId === id) closeRecipeDrawer();
    state.confirmDish = null;
    $('#confirmDialog').close();
    applyState(result.state);
    showToast(`已删除「${dish?.name || result.removed?.name || '这道菜'}」。`, 'info');
  } catch (error) {
    $('#confirmDialog').close();
    showToast(error.message, 'error');
    if (error.code === 'DISH_NOT_FOUND') { try { await loadState(); } catch { /* 保留当前画面 */ } }
  } finally {
    btn.disabled = false; btn.textContent = '确认删除';
  }
}

// ---------------------------------------------------------------------------
// 对话框：手动编辑做法
// ---------------------------------------------------------------------------
function openRecipeEditor(dishId) {
  const dish = dishById(dishId);
  if (!dish) return;
  state.editingRecipeFor = dishId;
  const dialog = $('#recipeEditorDialog');
  const recipe = dish.recipe;
  $('#recipeEditorFor').innerHTML = `正在为 <strong>${esc(dish.name)}</strong> ${recipe ? '修改做法' : '写下做法'} · ${esc(dish.category)}`;
  $('#recipeSummary').value = recipe?.summary || '';
  $('#recipeTime').value = recipe?.timeMin || '';
  $('#recipeDifficulty').value = recipe?.difficulty || '简单';
  $('#recipeIngredients').value = (recipe?.ingredients || []).map((item) => `${item.name} ${item.amount || '适量'}`).join('\n');
  $('#recipeSteps').value = (recipe?.steps || []).join('\n');
  $('#recipeTips').value = (recipe?.tips || []).join('\n');
  hideFormError('recipeFormError');
  if (!dialog.open) dialog.showModal();
  window.setTimeout(() => $(recipe ? '#recipeSummary' : '#recipeIngredients').focus(), 30);
}
function parseLines(value) { return String(value || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean); }
function parseIngredientLines(value) {
  return parseLines(value).map((line) => {
    // 先取完整的食材名，再按“空格或冒号”分出用量。
    // 不能对食材名用懒惰匹配，否则“番茄 2个”会被拆成“番”和“茄 2个”。
    const match = line.match(/^([^\s:：]+)(?:\s*[:：]\s*|\s+)(.*)$/);
    if (!match || !match[2].trim()) return { name: line.replace(/[:：]$/, ''), amount: '适量' };
    return { name: match[1], amount: match[2].trim() };
  }).filter((item) => item.name);
}
async function submitRecipeForm(event) {
  event.preventDefault();
  if (state.recipeSubmitting) return;
  const dishId = state.drawer?.dishId || state.editingRecipeFor;
  if (!dishId) return;
  const dish = dishById(dishId);
  if (!dish) { $('#recipeEditorDialog').close(); showToast('这道菜已经不在菜库里了。', 'error'); return; }
  hideFormError('recipeFormError');
  const ingredients = parseIngredientLines($('#recipeIngredients').value);
  let steps = parseLines($('#recipeSteps').value).map((line) => line.replace(/^(步骤\s*)?\d+\s*[.、)．:：]\s*/, '').trim()).filter(Boolean);
  const tips = parseLines($('#recipeTips').value);
  const timeRaw = $('#recipeTime').value.trim();
  const timeMin = timeRaw === '' ? null : Number(timeRaw);
  const difficulty = $('#recipeDifficulty').value;
  if (!ingredients.length) { showFormError('recipeFormError', '至少写一种食材，每行一种，例如“番茄 2个”。'); $('#recipeIngredients').focus(); return; }
  if (ingredients.some((item) => !item.name)) { showFormError('recipeFormError', '食材名称不能为空。'); $('#recipeIngredients').focus(); return; }
  if (!steps.length) { showFormError('recipeFormError', '至少写一个制作步骤，每行一步。'); $('#recipeSteps').focus(); return; }
  if (timeMin !== null && (!Number.isFinite(timeMin) || timeMin < 1 || timeMin > 1440)) { showFormError('recipeFormError', '用时请填写 1 到 1440 之间的分钟数，或者留空。'); $('#recipeTime').focus(); return; }
  const recipe = { summary: $('#recipeSummary').value.trim(), timeMin, difficulty, ingredients, steps, tips };
  state.recipeSubmitting = true;
  const button = $('#recipeSubmitBtn');
  button.disabled = true; button.innerHTML = '<span class="spinner"></span>正在保存…';
  try {
    const result = await api(`/api/dishes/${encodeURIComponent(dishId)}/recipe`, { method: 'POST', body: { strategy: 'manual', recipe } });
    state.recipeErrors.delete(dishId);
    const editor = $('#recipeEditorDialog');
    if (editor.open) editor.close();
    applyState(result.state);
    showToast(dish.recipe ? `「${dish.name}」的做法已更新。` : `已为「${dish.name}」保存亲手记录的做法。`, 'success');
    if (state.drawer?.dishId === dishId) openRecipe(dishId);
  } catch (error) {
    if (error.code === 'DISH_NOT_FOUND' || error.code === 'DISH_CHANGED') {
      $('#recipeEditorDialog').close(); showToast(error.message, 'error');
      try { await loadState(); } catch { /* 保留当前画面 */ }
      if (dishById(dishId)) openRecipe(dishId); else closeRecipeDrawer();
    } else showFormError('recipeFormError', error.message);
  } finally {
    state.recipeSubmitting = false;
    button.disabled = false; button.textContent = '保存做法';
  }
}

// ---------------------------------------------------------------------------
// 设置提交与其他操作
// ---------------------------------------------------------------------------
function setSettingsError(message) { showFormError('settingsError', message); }
function syncAiFieldAvailability() {
  const enabled = $('#aiEnabled')?.checked;
  for (const id of ['aiBaseUrl', 'aiModel', 'aiApiKey']) {
    const field = $(`#${id}`);
    if (field) field.disabled = !enabled;
  }
  const clear = $('#clearApiKey');
  if (clear) clear.disabled = !enabled;
  if (!enabled) { const clear = $('#clearApiKey'); if (clear) clear.checked = false; }
}
async function submitSettings(event) {
  event.preventDefault();
  if (state.settingsSubmitting) return;
  hideFormError('settingsError');
  const form = event.currentTarget;
  const servings = Number(form.querySelector('input[name="servings"]:checked')?.value);
  const avoidRecentDays = Number(form.querySelector('input[name="avoidRecentDays"]:checked')?.value);
  const balance = Boolean($('#balanceInput').checked);
  const demo = state.publicDemo;
  const aiEnabled = demo ? false : Boolean($('#aiEnabled')?.checked);
  const baseUrl = demo ? '' : $('#aiBaseUrl').value.trim();
  const model = demo ? '' : $('#aiModel').value.trim();
  const apiKey = demo ? '' : $('#aiApiKey').value.trim();
  const clearApiKey = demo ? false : Boolean($('#clearApiKey')?.checked);
  if (!demo && aiEnabled && !apiKey && !(state.data.settings.ai.hasKey && !clearApiKey)) {
    setSettingsError('想启用 AI，还需要填写 API Key（或配置环境变量 MENU_AI_API_KEY）。');
    $('#aiApiKey').focus(); return;
  }
  const patch = { servings, balance, avoidRecentDays };
  if (!demo) {
    const ai = { enabled: aiEnabled, baseUrl, model };
    if (apiKey) ai.apiKey = apiKey;
    if (clearApiKey) ai.clearApiKey = true;
    patch.ai = ai;
  }
  state.settingsSubmitting = true;
  const button = $('#settingsSubmitBtn');
  button.disabled = true; button.innerHTML = '<span class="spinner"></span>正在保存…';
  try {
    const result = await api('/api/settings', { method: 'PUT', body: patch });
    state.settingsSubmitting = false;
    applyState(result.state);
    showToast('偏好已保存，菜单会照着新的习惯来。', 'success');
  } catch (error) {
    setSettingsError(error.message);
  } finally {
    state.settingsSubmitting = false;
    if (button?.isConnected) { button.disabled = false; button.innerHTML = `${icon('check')}保存设置`; }
  }
}

async function refreshToday() {
  if (state.refreshing) return;
  state.refreshing = true;
  render();
  try {
    const result = await api('/api/daily/refresh', { method: 'POST', body: {} });
    state.refreshing = false;
    applyState(result.state);
    showToast('换了一桌新搭配，看看合不合胃口。', 'success');
  } catch (error) {
    state.refreshing = false;
    render();
    showToast(error.message, 'error');
  }
}

async function loadDemo() {
  if (state.loadingDemo) return;
  state.loadingDemo = true;
  render();
  try {
    const result = await api('/api/demo/load', { method: 'POST', body: {} });
    state.loadingDemo = false;
    applyState(result.state);
    showToast(result.added > 0 ? `已载入 ${result.added} 道示例菜，还都带着做法。` : '示例菜已经都在菜库里了。', 'success');
  } catch (error) {
    state.loadingDemo = false;
    render();
    showToast(error.message, 'error');
  }
}

async function copyTodayDishes() {
  const dishes = state.data.daily.dishIds.map(dishById).filter(Boolean);
  if (!dishes.length) return;
  const text = `今日菜单（${formatShortDate(state.data.today)}）：\n${dishes.map((dish, index) => `${index + 1}. ${dish.name}`).join('\n')}`;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const area = document.createElement('textarea');
      area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.append(area); area.select();
      if (!document.execCommand('copy')) throw new Error('copy failed');
      area.remove();
    }
    showToast('今日菜名已复制，去分享给一起吃饭的人吧。', 'success');
  } catch { showToast('没能写入剪贴板，可以直接选中菜名复制。', 'error'); }
}

async function loadState() {
  try {
    const [health, payload] = await Promise.all([api('/api/health'), api('/api/state')]);
    state.publicDemo = Boolean(health?.publicDemo);
    state.data = payload.state;
    loadPrepared();
    updateChrome();
    render();
  } catch (error) {
    renderFatal(error.message || '请稍后再试。');
  }
}

function gotoView(view) {
  if (!VALID_VIEWS.has(view)) view = 'today';
  if (location.hash.slice(1) !== view) location.hash = view;
  else { state.view = view; render(); }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function handleAction(element) {
  const action = element.dataset.action;
  const id = element.dataset.id;
  switch (action) {
    case 'refresh': await refreshToday(); break;
    case 'load-demo': await loadDemo(); break;
    case 'add-dish': openDishDialog(); break;
    case 'edit-dish': { const dish = dishById(id); if (dish) openDishDialog(dish); break; }
    case 'delete-dish': openDeleteConfirm(id); break;
    case 'open-recipe': openRecipe(id); break;
    case 'close-drawer': closeRecipeDrawer(); break;
    case 'retry-recipe': retryRecipe(id); break;
    case 'edit-recipe': {
      if (state.drawer?.dishId === id) closeRecipeDrawer();
      else if ($('#recipeDrawer')?.open) closeRecipeDrawer();
      openRecipeEditor(id);
      break;
    }
    case 'filter': state.filter = element.dataset.filter || '全部'; render(); break;
    case 'clear-filters': state.filter = '全部'; state.query = ''; render(); break;
    case 'clear-search': state.query = ''; render(); const input = $('#librarySearch'); if (input) input.focus(); break;
    case 'copy-dishes': await copyTodayDishes(); break;
    case 'toggle-prep': {
      const key = element.dataset.key;
      if (!key) break;
      if (state.prepared.has(key)) state.prepared.delete(key); else state.prepared.add(key);
      savePrepared();
      render();
      const list = buildPrepList();
      if (list.length && list.every((item) => state.prepared.has(item.key))) showToast('食材都备齐了，可以开火啦。', 'success');
      break;
    }
    case 'goto-settings': closeRecipeDrawer(); gotoView('settings'); break;
    case 'reload': await loadState(); break;
    default: break;
  }
}

// ---------------------------------------------------------------------------
// 事件绑定与启动
// ---------------------------------------------------------------------------
function bindEvents() {
  document.addEventListener('click', (event) => {
    const closer = event.target.closest('[data-close-dialog]');
    if (closer) { closer.closest('dialog')?.close(); return; }
    const actionEl = event.target.closest('[data-action]');
    if (actionEl) { handleAction(actionEl).catch((error) => showToast(error.message || '操作没有成功，请重试。', 'error')); return; }
    if (event.target instanceof HTMLDialogElement) event.target.close();
  });
  document.addEventListener('input', (event) => {
    if (event.target.id === 'librarySearch') {
      state.query = event.target.value;
      refreshLibraryResults();
    }
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'aiEnabled') syncAiFieldAvailability();
    if (event.target.id === 'clearApiKey' && event.target.checked) { const key = $('#aiApiKey'); if (key) { key.value = ''; } }
  });
  $('#dishForm')?.addEventListener('submit', submitDishForm);
  $('#recipeForm')?.addEventListener('submit', submitRecipeForm);
  // 偏好表单随视图动态渲染，必须用事件委托，不能只在启动时绑定一次。
  document.addEventListener('submit', (event) => {
    if (event.target.id === 'settingsForm') submitSettings(event);
  });
  $('#confirmBtn')?.addEventListener('click', confirmDelete);
  $('#recipeDrawer')?.addEventListener('close', () => { state.drawer = null; });
  $('#confirmDialog')?.addEventListener('close', () => {
    if (!$('#confirmBtn')?.disabled) state.confirmDish = null;
  });
  window.addEventListener('hashchange', () => {
    const view = VALID_VIEWS.has(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
    state.view = view;
    if (state.data) { render(); window.scrollTo(0, 0); }
  });
}

bindEvents();
loadState().then(() => {
  if (!location.hash) history.replaceState(null, '', `${location.pathname}${location.search}#${state.view}`);
});
