import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Относительные пути: собранную игру можно выложить на GitHub Pages или itch.io в любую папку.
  base: './',
  // В приложении нет ожидания внешних шрифтов при запуске без сети.
  plugins: [{
    name: 'mobile-offline',
    apply: (_config, env) => env.mode === 'mobile',
    transformIndexHtml: {
      order: 'pre',
      handler: html => html.replace(/<link[^>]+https:\/\/fonts\.googleapis\.com[^>]*>/g, ''),
    },
  }],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
