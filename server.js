#!/usr/bin/env node
import path from 'node:path';
import os from 'node:os';
import { promises as fs, readFileSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { APP_NAME, APP_VERSION } from './src/constants.js';
import { MenuStore } from './src/store.js';
import { createApp } from './src/app.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PORT = 5188;
const MAX_PORT_TRIES = 25;

function printHelp() {
  console.log([
    `${APP_NAME} ${APP_VERSION} —— 每日随机搭配的当日菜单推荐小工具`,
    '',
    '用法：node server.js [选项]',
    '  --port <端口>     首选端口（默认 5188，被占用时自动尝试下一个）',
    '  --host <地址>     监听地址（默认 127.0.0.1；容器或云部署可设为 0.0.0.0）',
    '  --data <文件>     数据文件路径（默认 ./data/menu.json）',
    '  --no-open         启动后不自动打开浏览器',
    '  --no-runtime      不读写 .runtime/port.txt（测试或便携场景）',
    '  --public-demo     公开体验模式：禁止通过网页配置 AI 连接',
    '  --help            显示这段帮助',
    '',
    '环境变量：MENU_HOST 监听地址；MENU_AI_API_KEY / MENU_AI_BASE_URL / MENU_AI_MODEL 作为 AI 配置兜底。',
  ].join('\n'));
}

function parseArgs(argv) {
  const options = {
    port: Number(process.env.PORT || DEFAULT_PORT),
    host: process.env.MENU_HOST || '127.0.0.1',
    open: true,
    runtime: true,
    publicDemo: process.env.SHIDAN_PUBLIC_DEMO === '1',
    data: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      i += 1;
      if (i >= argv.length) throw new Error(`选项 ${arg} 后面缺少参数。`);
      return argv[i];
    };
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--no-open') options.open = false;
    else if (arg === '--open') options.open = true;
    else if (arg === '--no-runtime') options.runtime = false;
    else if (arg === '--public-demo') options.publicDemo = true;
    else if (arg === '--port') options.port = Number(next());
    else if (arg.startsWith('--port=')) options.port = Number(arg.slice(7));
    else if (arg === '--host') options.host = next();
    else if (arg.startsWith('--host=')) options.host = arg.slice(7);
    else if (arg === '--data') options.data = next();
    else if (arg.startsWith('--data=')) options.data = arg.slice(7);
    else throw new Error(`不认识的选项：${arg}（用 --help 查看用法）`);
  }
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) throw new Error('端口必须是 0 到 65535 之间的整数。');
  if (typeof options.host !== 'string' || !options.host.trim() || /\s/.test(options.host)) throw new Error('监听地址格式不正确。');
  return options;
}

function runtimeFile(runtimeDir) {
  return path.join(runtimeDir, 'port.txt');
}

async function existingInstance(runtimeDir) {
  try {
    const info = JSON.parse(await fs.readFile(runtimeFile(runtimeDir), 'utf8'));
    if (!Number.isInteger(info.port) || info.port <= 0 || info.port > 65535) return null;
    const response = await fetch(`http://127.0.0.1:${info.port}/api/health`, { signal: AbortSignal.timeout(900) });
    if (!response.ok) return null;
    const health = await response.json();
    if (health?.ok && health.app === APP_NAME) return { ...info, url: `http://127.0.0.1:${info.port}` };
  } catch { /* 没有旧实例或已退出 */ }
  return null;
}

async function removeRuntimeFile(file, expectedPid = process.pid) {
  try {
    const current = JSON.parse(readFileSync(file, 'utf8'));
    if (current.pid === expectedPid) unlinkSync(file);
  } catch { /* 文件已不存在或不是我们的 */ }
}

function openBrowser(url) {
  try {
    let command;
    let args;
    if (process.platform === 'win32') {
      command = 'cmd.exe';
      args = ['/c', 'start', '', url];
    } else if (process.platform === 'darwin') {
      command = 'open';
      args = [url];
    } else {
      command = 'xdg-open';
      args = [url];
    }
    const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
  } catch { /* 打不开浏览器时用户仍可以手动复制地址 */ }
}

async function listenOnPort(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve(server.address().port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`启动失败：${error.message}`);
    process.exitCode = 1;
    return;
  }
  if (options.help) { printHelp(); return; }

  const dataFile = path.resolve(options.data || process.env.MENU_DATA_FILE || path.join(ROOT, 'data', 'menu.json'));
  const runtimeDir = path.join(ROOT, '.runtime');
  const file = runtimeFile(runtimeDir);
  const useRuntime = options.runtime && options.port !== 0;
  const wantsOpen = options.open && process.env.MENU_NO_OPEN !== '1';

  if (useRuntime) {
    const existing = await existingInstance(runtimeDir);
    if (existing) {
      console.log(`${APP_NAME} 已经在运行：${existing.url}`);
      console.log('已为你打开现有页面；如需重启，请先关闭原来的服务窗口。');
      if (wantsOpen) openBrowser(existing.url);
      return;
    }
  }

  let store;
  try {
    store = new MenuStore({ dataFile, env: process.env });
    await store.init();
  } catch (error) {
    console.error(`启动失败：无法读取或初始化数据文件。\n${error.message}`);
    process.exitCode = 1;
    return;
  }

  const { server } = createApp({ store, publicDir: path.join(ROOT, 'public'), logger: console, publicDemo: options.publicDemo });
  let actualPort = 0;
  const host = options.host;
  try {
    if (options.port === 0) {
      actualPort = await listenOnPort(server, 0, host);
    } else {
      let lastError = null;
      for (let offset = 0; offset < MAX_PORT_TRIES; offset += 1) {
        const candidate = options.port + offset;
        if (candidate > 65535) break;
        try {
          actualPort = await listenOnPort(server, candidate, host);
          break;
        } catch (error) {
          if (error.code !== 'EADDRINUSE' && error.code !== 'EACCES') throw error;
          lastError = error;
        }
      }
      if (!actualPort) throw lastError ?? new Error('找不到可用端口。');
    }
  } catch (error) {
    console.error(`启动失败：无法监听端口。${error.message}`);
    process.exitCode = 1;
    return;
  }

  const url = `http://127.0.0.1:${actualPort}`;
  if (useRuntime) {
    try {
      await fs.mkdir(runtimeDir, { recursive: true });
      await fs.writeFile(file, JSON.stringify({ pid: process.pid, port: actualPort, url, startedAt: new Date().toISOString() }, null, 2), 'utf8');
    } catch (error) {
      console.warn(`提示：无法写入运行信息文件（不影响使用）：${error.message}`);
    }
  }

  console.log('');
  console.log(`  ${APP_NAME} SHIDAN  ·  今日好好吃饭`);
  console.log('  ────────────────────────────────');
  console.log(`  打开页面   ${url}`);
  if (host !== '127.0.0.1') console.log(`  监听地址   ${host}:${actualPort}`);
  console.log(`  菜谱数据   ${dataFile}`);
  if (options.publicDemo) console.log('  公开体验   已开启（共享菜库，AI 设置仅本地版可改）');
  console.log('  使用提示   点击右上角「添加菜品」建立自己的菜库');
  console.log('  停止服务   在这个窗口按 Ctrl + C');
  console.log('');
  if (wantsOpen) openBrowser(url);

  let stopping = false;
  const shutdown = (signal) => {
    if (stopping) return;
    stopping = true;
    if (useRuntime) removeRuntimeFile(file);
    const force = setTimeout(() => process.exit(0), 1500);
    force.unref();
    server.close(() => { clearTimeout(force); process.exit(0); });
    server.closeAllConnections?.();
    if (signal) console.log('\n服务已停止，数据已经保存在本机，下次打开还在。');
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('exit', () => { if (useRuntime) removeRuntimeFile(file); });
  server.on('error', (error) => console.error(`服务运行中出错：${error.message}`));
}

process.on('unhandledRejection', (error) => {
  console.error('发生未处理的异常：', error);
});

main().catch((error) => {
  console.error(`启动失败：${error.message}`);
  process.exitCode = 1;
});
