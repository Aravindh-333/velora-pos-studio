import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:4000' }, fs: { allow: ['..'] } },
  // The 3D and chart libraries get their own files, so the billing screen stays light.
  build: { chunkSizeWarningLimit: 900 },
});
