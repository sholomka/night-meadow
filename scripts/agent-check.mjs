import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const options = { cwd, encoding: 'utf8' };
const changed = spawnSync('git', [
  'status', '--porcelain', '--untracked-files=normal', '--',
  'src', 'tests', 'scripts', 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts',
], options);

if (changed.status !== 0 || !changed.stdout.trim()) process.exit(0);

const result = spawnSync('npm run check', {
  ...options,
  shell: true,
  timeout: 55_000,
});
const message = result.status === 0
  ? 'Автоматическая проверка npm run check прошла.'
  : 'Автоматическая проверка npm run check завершилась ошибкой.\n'
    + (result.stderr || result.stdout || result.error?.message || '').slice(-3000);

console.log(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: message },
}));
