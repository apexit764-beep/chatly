import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
var r = function (p) { return fileURLToPath(new URL(p, import.meta.url)); };
function versionCheckPlugin() {
    var buildId = randomUUID();
    return {
        name: 'version-check',
        apply: 'build',
        generateBundle: function () {
            this.emitFile({
                type: 'asset',
                fileName: 'version.json',
                source: JSON.stringify({ v: buildId }),
            });
        },
        transformIndexHtml: function () {
            return [
                {
                    tag: 'script',
                    attrs: { 'data-build-id': buildId },
                    children: "(function(){var b=document.currentScript.getAttribute(\"data-build-id\");function c(){fetch(\"/version.json?_=\"+Date.now(),{cache:\"no-store\"}).then(function(r){return r.json()}).then(function(d){if(d.v&&d.v!==b)location.reload()}).catch(function(){})}document.addEventListener(\"visibilitychange\",function(){if(!document.hidden)c()});setInterval(c,300000)})();",
                    injectTo: 'head',
                },
            ];
        },
    };
}
/**
 * Deploys upload only what changed.
 * The entry is built as `assets-v2/index.js` (no hash), so the ~100 chunks that import it keep their
 * names when only app code in the entry changes. index.html loads a hashed copy of the entry
 * (`index-<hash>.js`, immutable like every other asset), and an import map points the chunks'
 * `./index.js` imports at that same copy, so the browser runs one instance and never caches a stale entry.
 */
function stableEntryPlugin() {
    return {
        name: 'stable-entry',
        apply: 'build',
        generateBundle: {
            order: 'post',
            handler: function (_, bundle) {
                var entry = Object.values(bundle).find(function (c) { return c.type === 'chunk' && c.isEntry; });
                var html = bundle['index.html'];
                if (!entry || !html || html.type !== 'asset')
                    return;
                var hash = createHash('sha256').update(entry.code).digest('base64url').replace(/[-_]/g, '').slice(0, 8);
                var copy = entry.fileName.replace(/\.js$/, "-".concat(hash, ".js"));
                this.emitFile({ type: 'asset', fileName: copy, source: entry.code });
                var from = "/".concat(entry.fileName);
                var to = "/".concat(copy);
                var src = String(html.source);
                var tag = "<script type=\"module\" crossorigin src=\"".concat(from, "\"></script>");
                if (!src.includes(tag))
                    this.error("stable-entry: entry script tag not found in index.html");
                html.source = src.replace(tag, "<script type=\"importmap\">{\"imports\":{\"".concat(from, "\":\"").concat(to, "\"}}</script>\n    <script type=\"module\" crossorigin src=\"").concat(to, "\"></script>"));
            },
        },
    };
}
export default defineConfig({
    base: '/',
    plugins: [react(), versionCheckPlugin(), stableEntryPlugin()],
    resolve: {
        alias: {
            '@': r('./src'),
            '@components': r('./src/components'),
            '@hooks': r('./src/hooks'),
            '@pages': r('./src/pages'),
            '@store': r('./src/store'),
            '@types': r('./src/types'),
            '@utils': r('./src/utils'),
            '@assets': r('./src/assets'),
            '@services': r('./src/services'),
        },
    },
    build: {
        outDir: 'dist',
        sourcemap: false,
        // Must match the directory served in production. Bump this (assets-v3, ...)
        // whenever a bad deploy may have left 404s cached in users' browsers —
        // /assets/* is served with a long immutable max-age, so a cached 404 for a
        // chunk sticks even after the file is restored. A fresh directory gives
        // every chunk a URL no browser has an entry for. See CLAUDE.md § Deploying.
        assetsDir: 'assets-v2',
        rollupOptions: {
            output: {
                // The entry keeps a fixed name, so the chunks that import it don't change name on every build.
                entryFileNames: 'assets-v2/[name].js',
            },
        },
    },
});
