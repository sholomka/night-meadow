import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const browser = process.env.BROWSER_BIN || [
  process.env.ProgramFiles && join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'),
  process.env['ProgramFiles(x86)'] && join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
].find((path) => path && existsSync(path));

if (!browser) throw new Error('Укажите путь к Chrome, Edge или Chromium в BROWSER_BIN.');

let reportResult;

const server = await createServer({
  root,
  resolve: {
    // Фикстура перехватывает и './game' (импорт в core/daily.ts), иначе Daily в сценариях
    // создавал бы настоящий game мимо фикстуры.
    alias: {
      './core/game': join(root, 'tests/browser/upgrade-cards-fixture.ts'),
      './game': join(root, 'tests/browser/upgrade-cards-fixture.ts'),
    },
  },
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'browser-regression',
    configureServer(vite) {
      vite.middlewares.use((request, response, next) => {
        const url = new URL(request.url, 'http://127.0.0.1');
        if (url.pathname !== '/__browser-test-result' || !reportResult) {
          next();
          return;
        }
        response.writeHead(204).end();
        reportResult(url.searchParams.get('failure'));
      });
    },
    transformIndexHtml(_html, { path, originalUrl }) {
      if (originalUrl?.includes('movement-test')) return [
        { tag: 'script', injectTo: 'head-prepend', children: `
          const query = window.matchMedia.bind(window);
          window.matchMedia = q => query(q === '(pointer: coarse)' ? 'all' : q);
          localStorage.setItem('nightMeadow.mode', 'classic');
          localStorage.setItem('night-meadow-graphics', location.search.endsWith('2d') ? '2d' : '3d-lite');
        ` },
        { tag: 'script', attrs: { type: 'module', src: '/tests/browser/movement.ts' }, injectTo: 'body' },
      ];
      if (originalUrl?.includes('cinema-test')) return [{tag:'script',attrs:{type:'module',src:'/tests/browser/cinema.ts'},injectTo:'body'}];
      if (path === '/tests/browser/scene.html' || path === '/tests/browser/crowd.html') return;
      if (path === '/tests/browser/hero-contrast.html' || path === '/tests/browser/boss.html' || path === '/tests/browser/meadow.html' || path === '/tests/browser/music.html' || path === '/tests/browser/heroes.html' || path === '/tests/browser/hero-look.html') return;
      if (originalUrl?.includes('story-test')) return [{tag:'script',attrs:{type:'module',src:'/tests/browser/story.ts'},injectTo:'body'}];
      if (originalUrl?.includes('loot-test')) return [{tag:'script',attrs:{type:'module',src:'/tests/browser/loot.ts'},injectTo:'body'}];
      return [{ tag: 'script', attrs: { type: 'module', src: originalUrl?.includes('camp-test') ? '/tests/browser/camp.ts' : originalUrl?.includes('campaign-test') ? '/tests/browser/campaign.ts' : '/tests/browser/upgrade-cards.ts' }, injectTo: 'body' }];
    },
  }],
});

const scenarios = [
  ...['2d', '3d'].map(mode => ({ path: '/?movement-test=' + mode, name: 'Touch movement ' + mode,
    flags: ['--window-size=390,790', '--enable-unsafe-swiftshader'], timeout: 60000 })),
  { path: '/?cinema-test', name: 'Cinematics', flags: ['--window-size=390,790'] },
  // В CI SwiftShader дважды загружает 3D-сцену при восстановлении из контрольной точки.
  { path: '/?story-test', name: 'Переход из деревни в лес и сохранение навыка', timeout: 90_000, flags: ['--window-size=390,790','--enable-unsafe-swiftshader'] },
  { path: '/?loot-test', name: 'Сундук, поражение, экипировка и новый забег', flags: ['--window-size=390,790','--enable-unsafe-swiftshader'] },
  { path: '/tests/browser/crowd.html', name: 'WebGL 2: 600 врагов и три режима детализации', flags: ['--enable-unsafe-swiftshader'] },
  { path: '/tests/browser/scene.html', name: 'WebGL 2: четыре локации и герои', flags: ['--enable-unsafe-swiftshader'] },
  { path: '/?campaign-test=sovereign', name: 'AI Sovereign на первой карте', flags: ['--window-size=390,790'] },
  { path: '/?campaign-test=legacy', name: 'Победа до кампании открывает вторую главу', flags: [] },
  { path: '/?camp-test', name: 'Лагерь: трата очка таланта сохраняется после перезагрузки', flags: [] },
  { path: '/tests/browser/hero-contrast.html', name: 'Hero contrast on level up', flags: [] },
  { path: '/tests/browser/hero-look.html', name: 'Лагерь: новая ступень облика вспыхивает надписью New look', flags: [] },
  { path: '/?campaign-test', name: 'Карта мира, заставки, итоги уровня и сохранение прогресса', flags: [] },
  { path: '/?campaign-test=finale', name: 'Последний уровень ведёт к финалу кампании', flags: [] },
  { path: '/?campaign-test=endless', name: 'Вторая ночь: переход, гибель, рекорд и завершение Daily', flags: [] },
  { path: '/', name: 'Два повышения уровня подряд', flags: [] },
  { path: '/tests/browser/music.html', name: 'Музыка локаций: темы звучат, различаются и сменяются плавно', flags: [] },
  {
    path: '/tests/browser/boss.html',
    name: 'Появление и выстрел Стража на Canvas и в Web Audio',
    flags: ['--autoplay-policy=no-user-gesture-required'],
  },
  { path: '/tests/browser/meadow.html', name: 'Ночная поляна: свет мага и толпа из 600 врагов', flags: [] },
  { path: '/tests/browser/meadow.html?chapter=peaks', name: 'Ледяные пики: метель, свет мага и толпа из 600 врагов', flags: [] },
  { path: '/tests/browser/meadow.html?rank=12&level=30', name: 'Герой-легенда в полном сиянии и толпа из 600 врагов', flags: [] },
  { path: '/tests/browser/meadow.html?rank=12&level=30&hero=seer&chapter=ruins', name: 'Провидица-легенда в руинах и толпа из 600 врагов', flags: [] },
];
const tempRoot = resolve(tmpdir());
const profilePrefix = 'night-meadow-browser-';

try {
  await server.listen();
  const { port } = server.httpServer.address();
  for (const { path, name, flags, timeout = 30_000 } of scenarios) {
    if (process.env.SCENARIO && !path.includes(process.env.SCENARIO)) continue;
    const profile = await mkdtemp(join(tempRoot, profilePrefix));
    try {
      const controller = new AbortController();
      const reported = new Promise((resolveResult) => { reportResult = resolveResult; });
      const browserExited = promisify(execFile)(browser, [
        '--headless',
        '--disable-background-networking',
        ...flags,
        `--user-data-dir=${profile}`,
        `http://127.0.0.1:${port}${path}`,
      ], { timeout, signal: controller.signal, windowsHide: true }).then(() => {
        throw new Error('Браузер закрылся до окончания проверки.');
      });

      try {
        const failure = await Promise.race([reported, browserExited]);
        if (failure !== null) throw new Error(failure);
      } catch (error) {
        throw new Error(`${name}. ${error.message}`, { cause: error });
      } finally {
        reportResult = undefined;
        controller.abort();
        await browserExited.catch(() => {});
      }
      console.log(`${name}. Проверка пройдена.`);
    } finally {
      if (dirname(profile) === tempRoot && basename(profile).startsWith(profilePrefix)) {
        await rm(profile, { recursive: true, force: true, maxRetries: 3 });
      }
    }
  }
} finally {
  await server.close();
}
