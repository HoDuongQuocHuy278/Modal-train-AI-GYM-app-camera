import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

const fePort = Number(process.env.FE_PORT) || 5573;
const beProxyTarget = process.env.VITE_BE_PROXY_TARGET || 'http://127.0.0.1:3500';
const aiProxyTarget = process.env.VITE_AI_PROXY_TARGET || 'http://127.0.0.1:8500';

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: fePort,
    strictPort: true,
    host: true,
    proxy: {
      '/api': {
        target: beProxyTarget,
        changeOrigin: true,
      },
      '/ai-api': {
        target: aiProxyTarget,
        changeOrigin: true,
        rewrite: (reqPath) => reqPath.replace(/^\/ai-api/, ''),
      },
    },
  },
  preview: {
    port: fePort,
    strictPort: true,
    host: true,
  },
});
