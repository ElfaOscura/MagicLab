# MagicLab · Página de inicio / nueva pestaña kawaii

Página web estática (sin servidor): notas, campanas de aviso, calendario y un almacén de enlaces ("objetos mágicos").
Todos los datos viven en el `localStorage` del navegador, en el **mismo origen (URL)** desde el que abras la página.

## Desarrollo y build
```
npm install
npm run dev        # servidor local con recarga
npm run build      # genera dist/
npm run preview    # prueba el build
```
`dist/` se puede subir tal cual a GitHub Pages, Netlify, etc. (rutas relativas, funciona en subcarpetas).

## Usarla como inicio / nueva pestaña
Pulsa **Fijar como inicio** en la propia página: copia la URL y explica los pasos por navegador.
- Firefox / Edge / Chrome (al iniciar): ajustes → página de inicio → pega la URL.
- Chrome en *nueva pestaña*: no permite una URL propia sin extensión (p. ej. «Custom New Tab URL»).
- Importante: los datos están ligados a la URL. Si cambias de dominio o de carpeta, empezarás con datos vacíos
  (usa **Gestionar → Importar / Respaldo** para exportar/restaurar un `.json`).

## Estructura
```
index.html
src/js/    módulos ES (main.js = punto de entrada; ops.js = lógica de datos; store.js = estado + localStorage)
src/css/   theme.css y app.css
public/img fondos e icono (se copian tal cual)
tools/     generadores de iconos (build-icons.mjs, requiere `npm i --no-save lucide-static`) y fondos (gen-assets.mjs)
```

## Notas
- Los favicons de los objetos se piden a `https://www.google.com/s2/favicons` (si falla, se usa un icono Lucide).
- Fuentes: Google Fonts (Fredoka, Mystery Quest, Nunito) con fuentes de reserva si no hay red.
- Iconos Lucide (ISC): `src/js/vendor/lucide-icons.js`.
