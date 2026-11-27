# MagicLab · Nueva pestaña kawaii (Manifest V3)

Extensión de Chrome sin build: la carpeta ES la extensión.

## Compilar y cargar
```
npm install
npm run build        # genera dist/
```
1. `chrome://extensions` → **Modo desarrollador** → **Cargar descomprimida** → elige la carpeta **dist/** (no la raíz).
2. Abre https://elfaoscura.github.io/Chincheta/ una vez → abre una pestaña nueva.
3. Tras cada cambio: `npm run build` y pulsa el botón de recargar de la extensión.

## Estructura
```
src/js/   módulos ES (main.js es el punto de entrada)   → se empaqueta en dist/assets/
src/css/  theme.css y app.css (se importan desde main.js)
public/   manifest.json, background.js, content-chincheta.js, shared/ops.js, icons/, img/  → se copian a dist/
index.html
```
## Cómo sincroniza
Usa la **API oficial de Chincheta** (`public/chincheta-api.js`, copia de `js/api/chincheta-api.js` del repo; se carga como content script junto a `content-chincheta.js`).
- **Chincheta → MagicLab:** `ChinchetaAPI.getAll()` cada 2 s y en focus/visibilidad; el service worker guarda la instantánea.
- **MagicLab → Chincheta:** lo que crees/edites se encola (`pendingOps`) y el content script lo aplica con `addNote/addTasks/addAlert/addEvent/updateItem/removeItem/setTaskDone…` y recarga Chincheta. Si Chincheta está a la vista, muestra "Aplicar y recargar".
- Cada operación se aplica una sola vez (registro `magiclab:ledger` en el almacenamiento de Chincheta) y las ids que da la API se enlazan con las del panel.
- Única excepción: la **nota fijada** (`settings.dockId`) se lee/escribe directamente porque la API aún no la expone.
- Los enlaces nuevos viven en una nota de enlaces llamada "✨ Almacén mágico". Icono, rareza y descripción de cada objeto se guardan solo en la extensión (`magicMeta`).
- Si actualizas `chincheta-api.js`, cópialo de nuevo a `public/`.

## Fuentes
`index.html` carga Fredoka, Mystery Quest y Nunito desde Google Fonts (permitido en la CSP). Sin red usa fuentes de reserva.
Para alojarlas en local: descarga los .woff2 a `public/fonts/`, añade `@font-face` en `src/css/theme.css` (url("/fonts/x.woff2")) y quita el `<link>` y los dominios de Google en la CSP del manifest.

## Otros
- Iconos Lucide (ISC): `src/js/vendor/lucide-icons.js`, generado con `tools/build-icons.mjs`.
- Chincheta en otra URL (fork/localhost): cambia `matches` en `public/manifest.json` y `CHINCHETA_ORIGIN` en `public/background.js`.
"# MagicLab" 
