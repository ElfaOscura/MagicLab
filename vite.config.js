import { defineConfig } from "vite";

// Sitio estático: `npm run build` genera dist/, que se puede alojar en cualquier hosting (GitHub Pages, Netlify…)
// o abrir con `npm run preview`.
//  - public/  → se copia tal cual a dist/ (img/…).
//  - src/     → js y css, empaquetados por Vite en dist/assets/ (el CSS se importa desde main.js).
export default defineConfig({
  base: "./", // rutas relativas: funciona en la raíz y en subcarpetas (p. ej. usuario.github.io/magiclab/)
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    cssCodeSplit: false,
    rollupOptions: { input: "index.html" },
  },
});
