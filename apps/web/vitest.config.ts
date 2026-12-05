import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/gitpick/dev/',
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.tsx', 'src/**/*.spec.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
});
