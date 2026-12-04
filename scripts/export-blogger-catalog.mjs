import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../exports');

const BLOGS = [
  { slug: 'peliculas-dvd', seccion: 'Películas DVD', base: 'https://www.area51.com.co' },
  { slug: 'juegos-pc', seccion: 'Juegos PC', base: 'https://pca51.blogspot.com' },
  { slug: 'series-tv', seccion: 'Series TV', base: 'https://tva51.blogspot.com' },
  { slug: 'series-anime', seccion: 'Series Anime', base: 'https://animea51.blogspot.com' },
  { slug: 'juegos-psp', seccion: 'Juegos PSP', base: 'https://pspa51.blogspot.com' },
  { slug: 'xbox-360', seccion: 'Xbox 360', base: 'https://x360a51.blogspot.com' },
];

const PAGE_SIZE = 150;
const YOUTUBE_EMBED_RE = /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=|shorts\/)|youtu\.be\/)\s*([A-Za-z0-9_-]{11})/i;
const IMG_SRC_RE = /<img\b[^>]*\bsrc=["']([^"']+)["']/i;
const RATING_LABEL_RE = /^(\d)-(\d)$/;

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractPostYoutubeId(contentHtml) {
  if (!contentHtml) return '';
  const match = contentHtml.match(YOUTUBE_EMBED_RE);
  return match ? match[1] : '';
}

function extractPostImage(entry) {
  const html = entry.content?.$t || '';
  const imgMatch = html.match(IMG_SRC_RE);
  if (imgMatch && imgMatch[1]) {
    let src = decodeHtmlEntities(imgMatch[1].trim());
    if (src.startsWith('//')) src = `https:${src}`;
    return src;
  }
  const thumb = entry.media$thumbnail?.url || '';
  if (!thumb) return '';
  return thumb
    .replace(/\/s72-c\//, '/w320/')
    .replace(/=s72-c(?=$|[&#?])/, '=w320');
}

function splitBloggerLabels(entry) {
  const terms = (entry.category || []).map((c) => String(c.term || '').trim()).filter(Boolean);
  let rating = '';
  const genres = [];

  for (const term of terms) {
    const ratingMatch = term.match(RATING_LABEL_RE);
    if (ratingMatch && !rating) {
      rating = `${ratingMatch[1]}.${ratingMatch[2]}`;
    } else {
      genres.push(term);
    }
  }
  return { rating, genres };
}

function formatDateLocal(isoString) {
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function csvEscape(value) {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(rows, headers) {
  const lines = [headers.map(csvEscape).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => csvEscape(row[h])).join(','));
  }
  // UTF-8 BOM for clean import in Excel and Google Sheets
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

async function fetchJsonWithRetry(url, attempts = 3) {
  let lastError;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Area51CatalogExporter/1.0' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastError;
}

async function exportBlog(blog) {
  const entries = [];
  let startIndex = 1;
  let totalExpected = null;

  while (true) {
    const url = `${blog.base}/feeds/posts/default?alt=json&orderby=published&max-results=${PAGE_SIZE}&start-index=${startIndex}`;
    const data = await fetchJsonWithRetry(url);
    const feed = data.feed || {};
    if (totalExpected === null) {
      totalExpected = Number.parseInt(feed.openSearch$totalResults?.$t || '0', 10);
    }
    const batch = feed.entry || [];
    if (batch.length === 0) break;

    entries.push(...batch);
    process.stdout.write(`  ${blog.seccion}: ${entries.length}/${totalExpected}\r`);

    if (entries.length >= totalExpected || batch.length < PAGE_SIZE) break;
    startIndex += batch.length;
  }
  console.log(`  ${blog.seccion}: ${entries.length}/${totalExpected} descargados`);

  // Deduplicate by Blogger entry ID in case feed shifted during fetch
  const seen = new Set();
  const normalized = [];
  for (let idx = 0; idx < entries.length; idx += 1) {
    const entry = entries[idx];
    const bloggerId = String(entry.id?.$t || '').split('post-').pop() || `${blog.slug}-${idx}`;
    if (seen.has(bloggerId)) continue;
    seen.add(bloggerId);

    const publishedIso = entry.published?.$t || '';
    const publishedMs = Date.parse(publishedIso);
    const { rating, genres } = splitBloggerLabels(entry);
    const alternateLink = (entry.link || []).find((l) => l.rel === 'alternate')?.href || '';

    normalized.push({
      blogger_id: bloggerId,
      seccion: blog.seccion,
      titulo: String(entry.title?.$t || '').replace(/\s+/g, ' ').trim(),
      generos: genres.join(', '),
      puntuacion_blogger: rating,
      youtube_id: extractPostYoutubeId(entry.content?.$t || ''),
      caratula_actual: extractPostImage(entry),
      url_post: alternateLink,
      fecha_publicacion_utc: formatDateLocal(publishedIso),
      fecha_iso: publishedIso,
      published_ms: Number.isFinite(publishedMs) ? publishedMs : 0,
      feed_pos: idx,
    });
  }

  // Strictly preserve publication order (newest first; tie-breaker by feed position)
  normalized.sort((a, b) => b.published_ms - a.published_ms || a.feed_pos - b.feed_pos);

  const total = normalized.length;
  return normalized.map((item, i) => ({
    orden_reciente: i + 1,
    orden_antiguedad: total - i,
    seccion: item.seccion,
    titulo: item.titulo,
    generos: item.generos,
    puntuacion_blogger: item.puntuacion_blogger,
    youtube_id: item.youtube_id,
    caratula_actual: item.caratula_actual,
    fecha_publicacion_utc: item.fecha_publicacion_utc,
    fecha_iso: item.fecha_iso,
    url_post: item.url_post,
    blogger_id: item.blogger_id,
    estado_api: 'Pendiente',
  }));
}

const CSV_HEADERS = [
  'orden_reciente',
  'orden_antiguedad',
  'seccion',
  'titulo',
  'generos',
  'puntuacion_blogger',
  'youtube_id',
  'caratula_actual',
  'fecha_publicacion_utc',
  'fecha_iso',
  'url_post',
  'blogger_id',
  'estado_api',
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const summary = [];
  const allItems = [];

  console.log('Iniciando exportación ordenada de las 6 secciones de Area51...');
  for (const blog of BLOGS) {
    const rows = await exportBlog(blog);
    const csvPath = path.join(OUT_DIR, `${blog.slug}.csv`);
    const jsonPath = path.join(OUT_DIR, `${blog.slug}.json`);
    fs.writeFileSync(csvPath, toCsv(rows, CSV_HEADERS), 'utf8');
    fs.writeFileSync(jsonPath, JSON.stringify(rows, null, 2), 'utf8');

    summary.push({
      seccion: blog.seccion,
      slug: blog.slug,
      total: rows.length,
      masReciente: rows[0]?.titulo || '',
      fechaMasReciente: rows[0]?.fecha_iso || '',
      masAntiguo: rows[rows.length - 1]?.titulo || '',
      fechaMasAntiguo: rows[rows.length - 1]?.fecha_iso || '',
    });
    allItems.push(...rows);
  }

  fs.writeFileSync(
    path.join(OUT_DIR, 'catalogo-blogger-completo.csv'),
    toCsv(allItems, CSV_HEADERS),
    'utf8',
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'catalogo-blogger-completo.json'),
    JSON.stringify({ exportedAt: new Date().toISOString(), summary, items: allItems }, null, 2),
    'utf8',
  );

  console.log('\nResumen de exportación:');
  console.table(summary);
  console.log(`Total global exportado: ${allItems.length} títulos en ${OUT_DIR}`);
}

main().catch((err) => {
  console.error('Error exportando catálogo:', err);
  process.exit(1);
});
