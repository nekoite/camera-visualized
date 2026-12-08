import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Use relative base path so assets & KaTeX fonts resolve properly on GitHub Pages (/camera-visualized/) and any custom path
  base: './',
  plugins: [react(), tailwindcss()],
});
