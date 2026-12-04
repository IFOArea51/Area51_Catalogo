import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractYouTubeId,
  sanitizeImageUrl,
  filterAndSortCatalog,
  buildWhatsAppUrl,
  normalizeCatalogItem,
} from '../lib/catalog-utils.js';

test('extractYouTubeId handles standard, short, embed URLs and raw IDs', () => {
  assert.equal(extractYouTubeId('GaMmw2t9g24'), 'GaMmw2t9g24');
  assert.equal(extractYouTubeId('https://www.youtube.com/watch?v=cqGjhVJWtEg'), 'cqGjhVJWtEg');
  assert.equal(extractYouTubeId('https://youtu.be/cqGjhVJWtEg?t=12'), 'cqGjhVJWtEg');
  assert.equal(extractYouTubeId('https://www.youtube.com/embed/cqGjhVJWtEg?autoplay=1'), 'cqGjhVJWtEg');
  assert.equal(extractYouTubeId('javascript:alert(1)'), '');
  assert.equal(extractYouTubeId('invalid-id'), '');
});

test('sanitizeImageUrl allows https, http, and local assets only', () => {
  assert.equal(sanitizeImageUrl('https://image.tmdb.org/t/p/w342/abc.jpg'), 'https://image.tmdb.org/t/p/w342/abc.jpg');
  assert.equal(sanitizeImageUrl('assets/covers/spider.svg'), 'assets/covers/spider.svg');
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeImageUrl('assets/../secret.txt'), '');
});

test('normalizeCatalogItem handles Blogger export shape preserving order and rating', () => {
  const item = normalizeCatalogItem({
    orden_reciente: 1,
    seccion: 'Películas DVD',
    titulo: 'El Corazon De La Bestia',
    generos: 'Acción, Thriller',
    puntuacion_blogger: '7.8',
    youtube_id: 'GaMmw2t9g24',
    caratula_actual: 'https://blogger.googleusercontent.com/poster.jpg',
    fecha_publicacion_utc: '2026-11-22 23:20:14',
    blogger_id: '123456',
  });

  assert.equal(item.id, '123456');
  assert.equal(item.orderIndex, 1);
  assert.equal(item.category, 'Películas DVD');
  assert.deepEqual(item.genres, ['Acción', 'Thriller']);
  assert.equal(item.rating, 7.8);
  assert.equal(item.youtubeId, 'GaMmw2t9g24');
  assert.equal(item.publishedDate, '2026-11-22');
});

test('filterAndSortCatalog preserves publication order and supports oldest/rating/title', () => {
  const sample = [
    normalizeCatalogItem({ orden_reciente: 2, seccion: 'Películas DVD', titulo: 'Beta', generos: 'Acción, Ciencia Ficción', anio: 2022, puntuacion_blogger: '7.4' }),
    normalizeCatalogItem({ orden_reciente: 1, seccion: 'Películas DVD', titulo: 'Alfa', generos: 'Acción, Animación', anio: 2024, puntuacion_blogger: '8.8' }),
    normalizeCatalogItem({ orden_reciente: 1, seccion: 'Juegos PC', titulo: 'Halo Infinite', generos: 'Acción', anio: 2021, puntuacion_blogger: '8.1' }),
  ];

  const recent = filterAndSortCatalog(sample, { category: 'Películas DVD', sort: 'recent' });
  assert.deepEqual(recent.map((x) => x.title), ['Alfa', 'Beta']);

  const oldest = filterAndSortCatalog(sample, { category: 'Películas DVD', sort: 'oldest' });
  assert.deepEqual(oldest.map((x) => x.title), ['Beta', 'Alfa']);

  const byQuery = filterAndSortCatalog(sample, { category: 'Películas DVD', query: 'ciEnCiA' });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].title, 'Beta');
});

test('buildWhatsAppUrl encodes message cleanly for multiple items', () => {
  const url = buildWhatsAppUrl('573103839770', [
    { title: 'Coyote vs. Acme', year: 2025, format: 'HD' },
    { title: 'GTA V', year: 2015, format: 'PC DVD' },
  ]);
  assert.ok(url.startsWith('https://wa.me/573103839770?text='));
  assert.ok(decodeURIComponent(url).includes('1. Coyote vs. Acme (2025) — HD'));
  assert.ok(decodeURIComponent(url).includes('2. GTA V (2015) — PC DVD'));
});
