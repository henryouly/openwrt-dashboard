import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const routerTarget = env.OPENWRT_PROXY_TARGET || 'http://192.168.1.1';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        // Proxy /ubus in dev so the browser can talk to a real OpenWRT router without CORS issues.
        '/ubus': {
          target: routerTarget,
          changeOrigin: true,
          secure: false,
          configure: (proxy) => {
            proxy.on('proxyRes', (proxyRes) => {
              const status = proxyRes.statusCode ?? 0;
              const location = proxyRes.headers.location;
              if (status >= 300 && status < 400 && location) {
                console.warn(
                  `[openwrt-proxy] Router returned HTTP ${status} redirect to ${location}. ` +
                    'Update OPENWRT_PROXY_TARGET in .env (e.g. switch http:// to https://) and restart Vite.',
                );
              }
            });
          },
        },
      },
    },
    build: {
      target: 'es2022',
      sourcemap: false,
    },
  };
});
