import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Относительные пути: собранную игру можно выложить на GitHub Pages или itch.io в любую папку.
  base: './',
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
