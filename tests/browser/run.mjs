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

const server = await createServer({
  root,
  resolve: {
    alias: { './core/game': join(root, 'tests/browser/upgrade-cards-fixture.ts') },
  },
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'browser-upgrade-cards',
    transformIndexHtml(_html, { path }) {
      if (path === '/tests/browser/boss.html') return;
      return [{ tag: 'script', attrs: { type: 'module', src: '/tests/browser/upgrade-cards.ts' }, injectTo: 'body' }];
    },
  }],
});

const scenarios = [
  { path: '/', name: 'Два повышения уровня подряд', flags: [] },
  {
    path: '/tests/browser/boss.html',
    name: 'Появление и выстрел Стража на Canvas и в Web Audio',
    flags: ['--autoplay-policy=no-user-gesture-required'],
  },
];
const tempRoot = resolve(tmpdir());
const profilePrefix = 'night-meadow-browser-';

try {
  await server.listen();
  const { port } = server.httpServer.address();
  for (const { path, name, flags } of scenarios) {
    const profile = await mkdtemp(join(tempRoot, profilePrefix));
    try {
      const { stdout } = await promisify(execFile)(browser, [
        '--headless',
        '--disable-background-networking',
        ...flags,
        `--user-data-dir=${profile}`,
        '--virtual-time-budget=3000',
        '--dump-dom',
        `http://127.0.0.1:${port}${path}`,
      ], { timeout: 15_000, windowsHide: true });

      if (!stdout.includes('<pre id="browser-test-passed">')) {
        const failure = stdout.match(/<pre id="browser-test-failed">([\s\S]*?)<\/pre>/)?.[1];
        throw new Error(`${name}. ${failure ?? 'Браузер завершился до окончания проверки.'}`);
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
