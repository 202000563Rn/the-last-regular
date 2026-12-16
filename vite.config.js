import { defineConfig } from 'vite';
// Relative paths let the same build work at any GitHub Pages address.
export default defineConfig({ base: './', build: { target: 'es2022' }, test: { include: ['tests/*.test.js'] } });
