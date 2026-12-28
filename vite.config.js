import { defineConfig } from 'vite';

// The published page can only talk to its own origin, so the browser itself enforces "never uploaded".
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

export default defineConfig({
  base: './', // works from any folder or subpath
  build: { chunkSizeWarningLimit: 900 },
  plugins: [{
    name: 'csp', apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
  }],
});
