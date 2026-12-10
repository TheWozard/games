import { execSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const root = resolve(import.meta.dirname, 'src');

// Every src/<name>/index.html is a page: the launcher plus one per game. No list to keep in sync.
// src/dev/ holds pages for development (the tile viewer at /dev/tiles/): `just dev` serves them,
// but they're never built, so they don't ship or get precached.
const pages = Object.fromEntries([
  ['index', resolve(root, 'index.html')],
  ...readdirSync(root, { withFileTypes: true })
    .filter(
      (d) => d.isDirectory() && d.name !== 'dev' && existsSync(resolve(root, d.name, 'index.html')),
    )
    .map((d) => [d.name, resolve(root, d.name, 'index.html')]),
]);

// The commit this build came from, shown on the launcher as %VITE_VERSION% so a phone can tell
// which deploy it's running.
function version() {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'dev';
  }
}
process.env.VITE_VERSION ??= version();

// The Changes page (src/changes/, linked from the launcher's commit id): the last CHANGES commits'
// messages, written into the page as it's built, grouped by day, newest first. Conventional Commits
// read as a game's name and what changed: "feat(orbs): ..." is New, under Orbs.
const CHANGES = 100;
const SCOPES: Record<string, string> = { blocks: 'Sliding Blocks', sort: 'Color Sort' };
const KINDS: Record<string, string> = { feat: 'New', fix: 'Fix', perf: 'Faster' };
const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function changes() {
  let log: string;
  try {
    log = execSync(`git log -${CHANGES} --format=%h%x09%as%x09%s`, { encoding: 'utf8' });
  } catch {
    return '<p class="changes-none">No history in this build.</p>';
  }
  const days = new Map<string, string[]>();
  for (const line of log.trim().split('\n')) {
    const [hash, date, subject] = line.split('\t');
    const m = /^(\w+)(?:\(([^)]*)\))?!?: (.*)$/.exec(subject);
    const [kind, scope, text] = m ? [m[1], m[2], m[3]] : ['', undefined, subject];
    const name = scope && (SCOPES[scope] ?? scope[0].toUpperCase() + scope.slice(1));
    const tag = KINDS[kind] ? `<span class="kind ${kind}">${KINDS[kind]}</span>` : '';
    const item =
      `<li>${tag}${name ? `<strong>${escape(name)}</strong> ` : ''}` +
      `${escape(text[0].toUpperCase() + text.slice(1))} <small>${hash}</small></li>`;
    days.set(date, [...(days.get(date) ?? []), item]);
  }
  return [...days]
    .map(([date, items]) => {
      const day = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      });
      return `<h2 class="pick-title">${day}</h2><ul>${items.join('')}</ul>`;
    })
    .join('');
}

export default defineConfig({
  root,
  publicDir: resolve(import.meta.dirname, 'public'),
  // Relative URLs, so the build works under https://thewozard.github.io/games/ or anywhere else.
  base: './',
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: { input: pages },
  },
  plugins: [
    {
      name: 'changes',
      transformIndexHtml: (html, { filename }) =>
        filename.endsWith('/changes/index.html') ?
          html.replace('<!-- changes -->', changes())
        : html,
    },
    svelte({ configFile: false }), // Svelte 5 handles <script lang="ts"> itself; no preprocessing needed
    VitePWA({
      // Registration lives in src/shared/app.ts (workbox-window); the manifest is public/manifest.webmanifest.
      injectRegister: false,
      registerType: 'autoUpdate',
      manifest: false,
      workbox: {
        // Precache the whole build so every game works offline after the first visit.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Each game is its own page, so don't rewrite unknown navigations to the launcher.
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  test: { root: import.meta.dirname, include: ['src/**/*.test.ts'] },
});
