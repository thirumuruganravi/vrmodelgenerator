import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        landing: resolve(__dirname, 'landing.html'),
        preview: resolve(__dirname, 'preview.html'),
        editor: resolve(__dirname, 'editor.html'),
        dashboard: resolve(__dirname, 'dashboard.html'),
        projects: resolve(__dirname, 'projects.html'),
        profile: resolve(__dirname, 'profile.html'),
        library: resolve(__dirname, 'model-library.html'),
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
});
