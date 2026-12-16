import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    proxy: process.env.DOTNET_BACKEND_URL
      ? {
          '/api': {
            target: process.env.DOTNET_BACKEND_URL,
            changeOrigin: true,
          },
        }
      : undefined,
  },
});
