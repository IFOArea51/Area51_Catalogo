# Catálogo Web Estático (PWA + Modo Offline)

Aplicación web estática ultrarrápida conectada a **Google Sheets + Google Apps Script** (solo lectura), diseñada para funcionar en PC de mostrador incluso **sin conexión a internet** gracias a IndexedDB + Service Worker.

- **Sitio en producción**: https://www.area51.com.co/
- **URL GitHub Pages**: https://ifoarea51.github.io/Area51_Catalogo/
- **Repositorio**: https://github.com/IFOArea51/Area51_Catalogo

## Estructura principal

- `index.html`, `styles.css`, `app.js` — Interfaz del catálogo.
- `config.js` — Configuración `SITE_CONFIG.appsScriptUrl` (URL `/exec` del Web App de Google Apps Script) y secciones iniciales.
- `lib/idb-cache.js` — Caché local persistente en IndexedDB (`area51_catalog_db`).
- `lib/catalog-utils.js` — Utilidades puras de filtrado, normalización y ordenamiento.
- `sw.js`, `manifest.webmanifest`, `assets/poster-fallback.svg` — Soporte PWA e instalable + caché offline de shell (`area51-catalogo-v12`) y carátulas (`area51-posters-v1`).
- `.nojekyll` — Evita que GitHub Pages procese archivos con Jekyll.

## Conexión con Google Sheets (Apps Script)

1. Libro maestro en Google Sheets (`Area51 - Catálogo Maestro`, ID `1_5Wk4gt-ufofW_9vmBrH5nNs_-fhEpTP_5RfeNnm5e0`, cuenta `ingenieria.area51@gmail.com`) con 2 hojas: `Multimedia` y `Juegos`.
2. Si actualizas `Code.gs` o `Panel.html` en `../area51-apps-script`, sube los cambios con `clasp push` y actualiza la implementación web con `clasp deploy -i ...`.
3. Verifica que `config.js` (`SITE_CONFIG.appsScriptUrl`) apunte a la URL `/exec` vigente.

## Modo Offline (PC del local sin internet)

1. Con internet activo, abre `https://www.area51.com.co/` una vez en Chrome o Edge.
2. En segundo plano descargará las secciones existentes hacia **IndexedDB** hasta mostrar **`Offline listo (6/6)`**, mientras el Service Worker (`sw.js`) guarda las carátulas visualizadas.
3. Recomendado: instala el catálogo como app de escritorio desde el icono **Instalar** en la barra de direcciones de Chrome/Edge para abrirlo directo incluso sin conexión.

## Publicación y actualizaciones en GitHub Pages (`www.area51.com.co`)

- **GitHub Pages (`Settings → Pages`)**: `Deploy from a branch` → `main` / `/ (root)`, `Custom domain` = `www.area51.com.co`, `Enforce HTTPS` activado.
- **DNS activo en MI.COM.CO (`area51.com.co`)**:
  - `CNAME` `www` → `ifoarea51.github.io` (`1 hora`)
  - `4 registros A` en `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (`1 hora`)
  - Registros de correo (`MX` y `TXT` SPF/DKIM/DMARC) intactos y pestaña **Redirección** en **Sin redirección**.
- **Para subir nuevos cambios desde esta carpeta** (sincronizando primero el archivo `CNAME` que GitHub creó en `main`):
  ```powershell
  cd D:\_IA\Area51-Catalogo\area51-catalogo
  git pull --rebase origin main
  git add .
  git commit -m "Actualizacion catalogo"
  git push origin main
  ```
