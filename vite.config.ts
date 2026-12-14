import http from 'node:http';
import https from 'node:https';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Dev-only dynamic proxy for secondary OpenWRT APs configured in the UI.
 * Browser POSTs to `/_ap-ubus` with `X-OpenWRT-Target: https://<ap-ip>/ubus`,
 * avoiding CORS and self-signed certificate issues without editing `.env`.
 */
function dynamicApProxyPlugin(): Plugin {
  return {
    name: 'openwrt-dynamic-ap-proxy',
    configureServer(server) {
      server.middlewares.use('/_ap-ubus', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }

        const rawTarget = req.headers['x-openwrt-target'];
        const targetStr = Array.isArray(rawTarget) ? rawTarget[0] : rawTarget;
        if (!targetStr) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Missing X-OpenWRT-Target header' }));
          return;
        }

        let targetUrl: URL;
        try {
          targetUrl = new URL(targetStr);
          if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
            throw new Error('Unsupported protocol');
          }
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Invalid AP target URL' }));
          return;
        }

        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          const body = Buffer.concat(chunks);
          const transport = targetUrl.protocol === 'https:' ? https : http;

          const proxyReq = transport.request(
            {
              protocol: targetUrl.protocol,
              hostname: targetUrl.hostname,
              port: targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80),
              path: `${targetUrl.pathname}${targetUrl.search}`,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Content-Length': body.length,
              },
              rejectUnauthorized: false,
              timeout: 8000,
            },
            (proxyRes) => {
              const status = proxyRes.statusCode ?? 502;
              const location = proxyRes.headers.location;
              if (status >= 300 && status < 400 && location) {
                console.warn(
                  `[openwrt-ap-proxy] AP ${targetUrl.origin} redirected to ${location}. Use https:// in the AP URL.`,
                );
              }
              res.statusCode = status;
              res.setHeader(
                'Content-Type',
                proxyRes.headers['content-type'] || 'application/json',
              );
              proxyRes.pipe(res);
            },
          );

          proxyReq.on('timeout', () => {
            proxyReq.destroy(new Error('Upstream AP request timed out'));
          });

          proxyReq.on('error', (err) => {
            if (!res.headersSent) {
              res.statusCode = 502;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  error: {
                    code: -32000,
                    message: `AP proxy error (${targetUrl.origin}): ${err.message}`,
                  },
                }),
              );
            }
          });

          proxyReq.write(body);
          proxyReq.end();
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const routerTarget = env.OPENWRT_PROXY_TARGET || 'http://192.168.1.1';

  return {
    plugins: [react(), dynamicApProxyPlugin()],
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
