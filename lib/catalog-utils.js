export const VALID_CATEGORIES = [
  'Películas DVD',
  'Juegos PC',
  'Series TV',
  'Series Anime',
  'Juegos PSP',
  'Xbox 360',
];

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extracts and validates an 11-character YouTube video ID from a URL or raw ID.
 * Returns an empty string if invalid.
 */
export function extractYouTubeId(input) {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] || '';
      return YOUTUBE_ID_RE.test(id) ? id : '';
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = url.searchParams.get('v');
      if (vParam && YOUTUBE_ID_RE.test(vParam)) return vParam;
      const segments = url.pathname.split('/').filter(Boolean);
      const markerIndex = segments.findIndex((s) => s === 'embed' || s === 'shorts' || s === 'live');
      if (markerIndex !== -1 && segments[markerIndex + 1] && YOUTUBE_ID_RE.test(segments[markerIndex + 1])) {
        return segments[markerIndex + 1];
      }
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Validates that an image URL uses http(s) or a safe relative path (assets/...).
 */
export function sanitizeImageUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('assets/') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Normalizes a catalog entry from Blogger export JSON, Apps Script JSON, or CSV.
 */
export function normalizeCatalogItem(raw, index = 0) {
  const title = String(raw?.title ?? raw?.titulo ?? '').trim();
  if (!title) return null;

  const rawCategory = String(raw?.category ?? raw?.seccion ?? raw?.categoria ?? 'Películas DVD').trim();
  const category = VALID_CATEGORIES.includes(rawCategory) ? rawCategory : rawCategory || 'Películas DVD';

  let genres = [];
  const rawGenres = raw?.genres ?? raw?.generos ?? '';
  if (Array.isArray(rawGenres)) {
    genres = rawGenres.map((g) => String(g).trim()).filter(Boolean);
  } else if (typeof rawGenres === 'string') {
    genres = rawGenres
      .split(/[,;|]/)
      .map((g) => g.trim())
      .filter(Boolean);
  }

  const yearNum = Number.parseInt(String(raw?.year ?? raw?.anio ?? ''), 10);
  const year = Number.isFinite(yearNum) && yearNum >= 1900 && yearNum <= 2100 ? yearNum : null;

  const ratingSource = raw?.rating ?? raw?.puntuacion_api ?? raw?.puntuacion_blogger ?? raw?.puntuacion ?? '';
  const ratingRaw = Number.parseFloat(String(ratingSource).replace(',', '.'));
  const rating = Number.isFinite(ratingRaw) && ratingRaw >= 0 && ratingRaw <= 10
    ? Math.round(ratingRaw * 10) / 10
    : null;

  const youtubeId = extractYouTubeId(
    String(raw?.youtubeId ?? raw?.trailer_api ?? raw?.youtube_id ?? raw?.youtube ?? raw?.trailer ?? ''),
  );
  const poster = sanitizeImageUrl(
    String(raw?.poster ?? raw?.caratula_api ?? raw?.caratula_actual ?? raw?.caratula ?? raw?.imagen ?? ''),
  );

  const slugBase = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const id = String(raw?.id ?? raw?.api_id ?? raw?.blogger_id ?? '').trim() || `${slugBase || 'item'}-${index + 1}`;
  const orderNum = Number(raw?.order ?? raw?.orden ?? raw?.orden_reciente);
  const orderIndex = Number.isFinite(orderNum) && orderNum > 0 ? orderNum : index + 1;

  return {
    id,
    title,
    category,
    genres,
    year,
    rating,
    format: String(raw?.format ?? raw?.formato ?? '').trim(),
    language: String(raw?.language ?? raw?.idioma ?? '').trim(),
    duration: String(raw?.duration ?? raw?.duracion ?? '').trim(),
    synopsis: String(raw?.synopsis ?? raw?.sinopsis ?? '').trim(),
    poster,
    youtubeId,
    publishedDate: String(raw?.fecha_publicacion_utc ?? raw?.fecha_iso ?? '').slice(0, 10),
    orderIndex,
  };
}

/**
 * Filters and sorts catalog items cleanly without mutating the source array.
 * Default sort ("recent") preserves publication order (`orderIndex` ascending: 1 = newest).
 */
export function filterAndSortCatalog(items, options = {}) {
  const {
    category = 'Todas',
    genres = [],
    query = '',
    sort = 'recent',
  } = options;

  const normalizedQuery = query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const requiredGenres = Array.isArray(genres) ? genres : [];

  const filtered = items.filter((item) => {
    if (category && category !== 'Todas' && item.category !== category) {
      return false;
    }

    if (requiredGenres.length > 0) {
      const matchesAll = requiredGenres.every((g) => item.genres.includes(g));
      if (!matchesAll) return false;
    }

    if (normalizedQuery) {
      const haystack = [
        item.title,
        item.category,
        item.year ? String(item.year) : '',
        item.format,
        item.language,
        item.genres.join(' '),
        item.synopsis,
      ]
        .join(' ')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  if (sort === 'oldest') {
    sorted.sort((a, b) => b.orderIndex - a.orderIndex);
  } else if (sort === 'rating') {
    sorted.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.orderIndex - b.orderIndex);
  } else if (sort === 'year') {
    sorted.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.orderIndex - b.orderIndex);
  } else if (sort === 'title') {
    sorted.sort((a, b) => a.title.localeCompare(b.title, 'es'));
  } else {
    sorted.sort((a, b) => a.orderIndex - b.orderIndex);
  }

  return sorted;
}

/**
 * Builds a WhatsApp consultation URL for one or multiple catalog items.
 */
export function buildWhatsAppUrl(phoneDigits, items) {
  const cleanPhone = String(phoneDigits || '').replace(/\D/g, '');
  if (!cleanPhone || !Array.isArray(items) || items.length === 0) return '';

  const lines = items.map((item, idx) => {
    const yearSuffix = item.year ? ` (${item.year})` : '';
    const formatSuffix = item.format ? ` — ${item.format}` : '';
    return `${idx + 1}. ${item.title}${yearSuffix}${formatSuffix}`;
  });

  const intro = items.length === 1
    ? 'Hola Area51, me interesa información sobre este título del catálogo:'
    : 'Hola Area51, me interesa información sobre estos títulos de mi lista:';

  const text = `${intro}\n\n${lines.join('\n')}`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}
