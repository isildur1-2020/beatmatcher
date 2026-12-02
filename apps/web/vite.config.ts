import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': API_URL,
      '/media': API_URL,
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': API_URL,
      '/media': API_URL,
    },
  },
  build: {
    target: 'es2023',
    sourcemap: true,
  },
});
