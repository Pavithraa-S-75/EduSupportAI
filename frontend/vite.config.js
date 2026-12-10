import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', setupFiles: './src/testSetup.js' },
  server: { proxy: { '/api': 'http://127.0.0.1:3001' } },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const moduleId = id.replaceAll('\\', '/');
          if (/node_modules\/(recharts|d3-[^/]+|victory-vendor)\//.test(moduleId)) return 'charts';
          if (/node_modules\/(react|react-dom)\//.test(moduleId)) return 'react-vendor';
        }
      }
    }
  }
});
