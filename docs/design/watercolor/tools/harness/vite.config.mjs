import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Runs the real AppShell in a browser with the native plugins faked (mocks.ts), for screenshots.
// Lives inside the repo, so node_modules and src resolve from the repo root.
const repo = path.resolve(import.meta.dirname, '../../../../..');
const appVersion = JSON.parse(readFileSync(path.join(repo, 'package.json'), 'utf-8')).version;

function webTestPage(version) {
  return {
    name: 'judexp-web-test-page',
    transformIndexHtml(html) {
      return {
        html: html
          .replace(/^.*href="\/fonts2?\/fonts\.css".*\n/gm, '')
          .replace('<title>Judexp harness</title>', '<title>Judexp, bản thử</title>'),
        tags: [
          { tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' }, injectTo: 'head' },
          {
            tag: 'div',
            attrs: {
              id: 'web-test-badge',
              style:
                'position:fixed;left:50%;bottom:0;transform:translateX(-50%);z-index:99999;pointer-events:none;' +
                'padding:0 8px;border-radius:6px 6px 0 0;background:#1a1714;color:#f7eedb;font:10px/1.4 system-ui;white-space:nowrap',
            },
            children: `Bản thử ${version}, dữ liệu giả`,
            injectTo: 'body',
          },
        ],
      };
    },
  };
}

export default defineConfig(({ command }) => {
  const building = command === 'build';
  const version = building
    ? execFileSync('git', ['describe', '--tags', '--always', '--dirty'], { cwd: repo, encoding: 'utf-8' }).trim()
    : 'harness';
  return {
    root: import.meta.dirname,
    base: './',
    publicDir: building ? false : 'public',
    plugins: [react(), ...(building ? [webTestPage(`${appVersion} (${version})`)] : [])],
    define: { __APP_VERSION__: JSON.stringify(appVersion) },
    resolve: { alias: { '@app': path.join(repo, 'src') } },
    build: { outDir: path.join(repo, 'dist-web'), emptyOutDir: true, chunkSizeWarningLimit: 2000 },
    server: { port: 5199, strictPort: true, fs: { allow: [repo] } },
  };
});
