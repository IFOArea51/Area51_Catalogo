# Catálogo Web Estático (PWA + Modo Offline)

Aplicación web estática ultrarrápida conectada a **Google Sheets + Google Apps Script** (solo lectura), diseñada para funcionar en PC de mostrador incluso **sin conexión a internet** gracias a IndexedDB + Service Worker.

## Estructura principal

- `index.html`, `styles.css`, `app.js` — Interfaz del catálogo.
- `config.js` — URL del Web App de Google Apps Script (`APPS_SCRIPT_URL`) y título de página.
- `lib/idb-cache.js` — Caché local persistente en IndexedDB (`area51_catalog_db`).
- `lib/catalog-utils.js` — Utilidades puras de filtrado, normalización y ordenamiento.
- `sw.js`, `manifest.webmanifest`, `assets/poster-fallback.svg` — Soporte PWA e instalable + caché offline de shell y carátulas.
- `.nojekyll` — Evita que GitHub Pages procese archivos con Jekyll.

## Conexión con Google Sheets (Apps Script)

1. Abre el Google Sheet maestro con las 2 pestañas (`Multimedia` y `Juegos`).
2. Si actualizaste `Code.gs` o `Panel.html` en `../area51-apps-script`, sube los cambios con `clasp push` y actualiza la implementación web.
3. Verifica que `config.js` apunte a la URL `/exec` vigente de tu Google Apps Script.

## Modo Offline (PC del local sin internet)

1. Con internet activo, abre el catálogo una vez en Chrome o Edge.
2. En segundo plano descargará las secciones existentes hacia **IndexedDB** hasta mostrar **`Offline listo`** en la barra de estado, mientras el Service Worker (`sw.js`) guarda las carátulas visualizadas.
3. Recomendado: instala el catálogo como app de escritorio desde el icono **Instalar** en la barra de direcciones de Chrome/Edge para abrirlo directo incluso sin conexión.

## Publicación en GitHub Pages (`www.area51.com.co`)

1. Crea un repositorio en GitHub (por ejemplo `catalogo-web`) y sube únicamente el contenido de esta carpeta `area51-catalogo/` (asegúrate de incluir `.nojekyll`, `index.html`, `styles.css`, `app.js`, `config.js`, `manifest.webmanifest`, `sw.js`, `lib/` y `assets/`).
2. En GitHub: **Settings → Pages → Build and deployment**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` / `/ (root)` → **Save**.
3. En **Custom domain** escribe `www.area51.com.co` y guarda (GitHub creará el archivo `CNAME` automáticamente).
4. En el panel DNS de tu dominio (`area51.com.co`), crea un registro:
   - **Tipo**: `CNAME`
   - **Nombre / Host**: `www`
   - **Destino / Valor**: `<tu-usuario-github>.github.io`
5. Cuando el DNS propague, vuelve a **Settings → Pages** y activa **Enforce HTTPS**.
