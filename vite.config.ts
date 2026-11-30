import { defineConfig, loadEnv } from 'vite';
import path from 'path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:8080';

  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': path.resolve(__dirname, './src') } },
    build: {
      rollupOptions: {
        output: {
          // Vendor separado por dominio: cambian poco entre deploys, así el
          // browser los cachea aunque el código de la app cambie.
          // lucide-react queda afuera a propósito: se code-splitea por ícono.
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
            // lucide-react se code-splitea por ícono; el resto de deps va junto.
            if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) return;
            return 'vendor-data';
          },
        },
      },
    },
    server: {
      // SuperTokens tiene websiteDomain = http://localhost:5173 por defecto:
      // el callback de Google vuelve a este puerto.
      port: 5173,
      strictPort: true,
      // En desarrollo /api/* se redirige al backend (evita CORS).
      proxy: { '/api': { target: proxyTarget, changeOrigin: true } },
    },
  };
});
