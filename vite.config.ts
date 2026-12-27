import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';
import { defineConfig } from 'vitest/config';

// GitHub Pages では BASE_PATH="/experiential-manual-editor" のようにリポジトリ名を与える。空ならルートに置く。
const base = (process.env.BASE_PATH ?? '') as '' | `/${string}`;

export default defineConfig({
  plugins: [
    // SvelteKit 3 では svelte.config.js を使わず、SvelteKit の設定をここで渡す。
    // withPwa が SvelteKit のプラグイン（sveltekit()）と PWA のプラグインをまとめて返す。
    withPwa(
      {
        // SPA として出力する。どの URL でも index.html を返す前提（GitHub Pages では 404.html を別に用意しない）。
        adapter: adapter({ pages: 'build', assets: 'build', fallback: 'index.html', precompress: false, strict: true }),
        paths: {
          // GitHub Pages のプロジェクトページでは "/リポジトリ名" になる。ビルド時に環境変数 BASE_PATH で与える。
          base
        }
      },
      {
        // 新しい版の service worker を自動で有効にする。編集中のデータは localStorage の下書きに残る。
        registerType: 'autoUpdate',
        strategies: 'generateSW',
        // spa: SPA の入口（adapter-static が build の最後に書く index.html）を、事前に保存する一覧へ足す。
        // 足さないと、オフラインで開いたときに service worker の navigation 応答が失敗する。
        kit: { adapterFallback: 'index.html', trailingSlash: 'never', spa: true },
        manifest: {
          name: 'Experiential Manual Editor',
          short_name: 'Manual Editor',
          description: '体験型の操作マニュアルを画面の上で作るツールの試作',
          lang: 'ja',
          start_url: `${base}/`,
          scope: `${base}/`,
          display: 'standalone',
          background_color: '#f6f7f9',
          theme_color: '#1f5fbf',
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        },
        generateSW: {
          // 前の版の workbox が作った、形の合わない古いキャッシュを消す（@vite-pwa/sveltekit 1 系では既定で有効だった）。
          cleanupOutdatedCaches: true,
          globPatterns: ['client/**/*.{js,css,ico,png,svg,webp,json,webmanifest}'],
          // @vite-pwa/sveltekit は 'prerendered/**/*.{html,json}' を必ず足す。このアプリには事前に描画するページが無く、
          // 当てはまるファイルが 1 つも無いので、そのままだとビルドが止まる。警告にとどめる。
          globStrict: false,
          // 例の画像（架空の券売機の画面）とヘルプの画面（editor のスクリーンショット）は大きいので、事前の保存の対象から外す。見たときにネットワークから取る。
          globIgnores: ['**/examples/img/**', '**/help/assets/**']
        },
        devOptions: { enabled: false }
      }
    )
  ],
  test: {
    // 操作の層（packages/ops）と CLI（packages/cli）のテストも、ここでまとめて実行する
    include: ['src/**/*.test.ts', 'packages/ops/test/**/*.test.ts', 'packages/cli/test/**/*.test.ts'],
    environment: 'node'
  }
});
