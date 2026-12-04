import { SITE_CONFIG } from './config.js';
import {
  normalizeCatalogItem,
  filterAndSortCatalog,
} from './lib/catalog-utils.js';
import {
  getCachedSection,
  saveCachedSection,
  getCachedManifest,
  saveCachedManifest,
} from './lib/idb-cache.js';

const PAGE_SIZE = 18;
const MAX_GENRE_CHIPS = 20;
const STORAGE_KEYS = {
  theme: 'a51_color_scheme',
  palette: 'a51_palette',
};

const VALID_PALETTES = ['ocean', 'emerald', 'amber', 'crimson', 'violet'];

const state = {
  sections: [...SITE_CONFIG.sections],
  remoteManifestRev: '',
  manifestSectionsMap: new Map(),
  sectionCache: new Map(),
  items: [],
  sectionId: SITE_CONFIG.sections[0].id,
  selectedGenres: [],
  query: '',
  sort: 'recent',
  page: 1,
  isLoading: false,
  cacheNote: '',
  isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
};

const el = {
  siteHeader: document.getElementById('siteHeader'),
  mobileMenuBtn: document.getElementById('mobileMenuBtn'),
  mobileActiveSectionLabel: document.getElementById('mobileActiveSectionLabel'),
  mobileGenresBtn: document.getElementById('mobileGenresBtn'),
  mobileActiveGenreLabel: document.getElementById('mobileActiveGenreLabel'),
  closeMobileGenresBtn: document.getElementById('closeMobileGenresBtn'),
  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  paletteSelect: document.getElementById('paletteSelect'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  categoryTabs: document.getElementById('categoryTabs'),
  resultsSummary: document.getElementById('resultsSummary'),
  cacheStatusBadge: document.getElementById('cacheStatusBadge'),
  sortSelect: document.getElementById('sortSelect'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  genreChips: document.getElementById('genreChips'),
  bottomGenresBar: document.getElementById('bottomGenresBar'),
  catalogGrid: document.getElementById('catalogGrid'),
  emptyState: document.getElementById('emptyState'),
  emptyResetBtn: document.getElementById('emptyResetBtn'),
  prevPageBtn: document.getElementById('prevPageBtn'),
  nextPageBtn: document.getElementById('nextPageBtn'),
  pageIndicator: document.getElementById('pageIndicator'),
  detailDialog: document.getElementById('detailDialog'),
  detailCategoryBadge: document.getElementById('detailCategoryBadge'),
  detailTitle: document.getElementById('detailTitle'),
  detailPoster: document.getElementById('detailPoster'),
  detailMetaList: document.getElementById('detailMetaList'),
  detailGenres: document.getElementById('detailGenres'),
  detailSynopsis: document.getElementById('detailSynopsis'),
  trailerSection: document.getElementById('trailerSection'),
  trailerContainer: document.getElementById('trailerContainer'),
  noTrailerHint: document.getElementById('noTrailerHint'),
};

function readStorage(key, fallback = '') {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null || value === undefined || value === '') {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore blocked storage gracefully.
  }
}

function getSystemScheme() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function getEffectiveScheme() {
  const stored = readStorage(STORAGE_KEYS.theme, '');
  return stored === 'light' || stored === 'dark' ? stored : getSystemScheme();
}

function syncThemeUi() {
  const effective = getEffectiveScheme();
  el.themeToggleBtn.textContent = effective === 'dark' ? '☀ Claro' : '☾ Oscuro';
}

function toggleColorScheme() {
  const current = getEffectiveScheme();
  const target = current === 'dark' ? 'light' : 'dark';
  const system = getSystemScheme();
  const meta = document.querySelector('meta[name="color-scheme"]');

  if (target === system) {
    writeStorage(STORAGE_KEYS.theme, null);
    if (meta) meta.content = 'light dark';
  } else {
    writeStorage(STORAGE_KEYS.theme, target);
    if (meta) meta.content = target;
  }
  syncThemeUi();
}

function applyPalette(paletteName) {
  const safe = VALID_PALETTES.includes(paletteName) ? paletteName : 'ocean';
  document.documentElement.dataset.palette = safe;
  el.paletteSelect.value = safe;
  writeStorage(STORAGE_KEYS.palette, safe);
}

function setMobileMenuOpen(open) {
  if (!el.siteHeader || !el.mobileMenuBtn) return;
  const next = Boolean(open);
  el.siteHeader.classList.toggle('is-mobile-menu-open', next);
  el.mobileMenuBtn.setAttribute('aria-expanded', String(next));
  if (next) {
    el.siteHeader.classList.remove('is-scroll-hidden');
    setMobileGenresOpen(false);
  }
}

function setMobileGenresOpen(open) {
  if (!el.bottomGenresBar || !el.mobileGenresBtn) return;
  const next = Boolean(open);
  el.bottomGenresBar.classList.toggle('is-mobile-open', next);
  el.mobileGenresBtn.setAttribute('aria-expanded', String(next));
  if (next) {
    setMobileMenuOpen(false);
  }
}

function syncMobileToolbarLabels() {
  if (el.mobileActiveSectionLabel) {
    const activeSec = state.sections.find((s) => s.id === state.sectionId);
    el.mobileActiveSectionLabel.textContent = activeSec?.label || 'Secciones';
  }
  if (el.mobileActiveGenreLabel && el.mobileGenresBtn) {
    const activeGenre = state.selectedGenres[0] || '';
    el.mobileActiveGenreLabel.textContent = activeGenre || 'Géneros';
    el.mobileGenresBtn.classList.toggle('has-active-genre', Boolean(activeGenre));
  }
}

function syncBottomBarPadding() {
  if (!el.bottomGenresBar) return;
  const h = Math.ceil(el.bottomGenresBar.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--bottom-bar-h', `${h}px`);
}

function installObserversAndDialogFallbacks() {
  if ('ResizeObserver' in window && el.bottomGenresBar) {
    const ro = new ResizeObserver(() => syncBottomBarPadding());
    ro.observe(el.bottomGenresBar);
  }

  el.detailDialog.addEventListener('close', () => {
    el.detailDialog.returnValue = '';
    el.trailerContainer.replaceChildren();
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    el.detailDialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, el.detailDialog);
    });
    el.detailDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, el.detailDialog)) {
        el.detailDialog.close();
      }
      pressedOutside = false;
    });
  }
}

function getAvailableGenres() {
  const counts = new Map();
  for (const item of state.items) {
    for (const genre of item.genres) {
      if (/^\d+(?:-\d+)?$/.test(genre)) continue;
      counts.set(genre, (counts.get(genre) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .slice(0, MAX_GENRE_CHIPS)
    .map(([genre, count]) => ({ genre, count }));
}

function renderCategoryTabs() {
  const fragment = document.createDocumentFragment();

  for (const sec of state.sections) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'section-tab';
    btn.setAttribute('aria-pressed', String(state.sectionId === sec.id));

    const labelSpan = document.createElement('span');
    labelSpan.textContent = sec.label;
    btn.appendChild(labelSpan);

    const cached = state.sectionCache.get(sec.id);
    const metaInfo = state.manifestSectionsMap.get(sec.id);
    const countNum = cached ? cached.length : metaInfo?.total;
    if (Number.isFinite(countNum) && countNum > 0) {
      const countSpan = document.createElement('span');
      countSpan.className = 'tab-count';
      countSpan.textContent = String(countNum);
      btn.appendChild(countSpan);
    }

    btn.addEventListener('click', () => {
      setMobileMenuOpen(false);
      if (state.sectionId === sec.id) return;
      state.sectionId = sec.id;
      state.selectedGenres = [];
      state.page = 1;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      loadSection(sec.id);
    });
    fragment.appendChild(btn);
  }

  el.categoryTabs.replaceChildren(fragment);
  syncMobileToolbarLabels();
}

function renderGenreChips() {
  const available = getAvailableGenres();
  const fragment = document.createDocumentFragment();

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'chip-btn';
  allBtn.setAttribute('aria-pressed', String(state.selectedGenres.length === 0));
  allBtn.textContent = 'Todos';
  allBtn.addEventListener('click', () => {
    state.selectedGenres = [];
    state.page = 1;
    setMobileGenresOpen(false);
    renderAll();
  });
  fragment.appendChild(allBtn);

  for (const { genre } of available) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip-btn';
    const isSelected = state.selectedGenres.includes(genre);
    btn.setAttribute('aria-pressed', String(isSelected));
    btn.textContent = genre;
    btn.title = genre;
    btn.addEventListener('click', () => {
      state.selectedGenres = isSelected ? [] : [genre];
      state.page = 1;
      setMobileGenresOpen(false);
      renderAll();
    });
    fragment.appendChild(btn);
  }

  el.genreChips.replaceChildren(fragment);
  syncMobileToolbarLabels();
  syncBottomBarPadding();
}

function renderCatalog() {
  const sectionLabel =
    state.sections.find((s) => s.id === state.sectionId)?.label || state.sectionId;

  if (state.isOffline) {
    el.cacheStatusBadge.textContent = 'Modo offline (caché local)';
    el.cacheStatusBadge.hidden = false;
  } else if (state.cacheNote) {
    el.cacheStatusBadge.textContent = state.cacheNote;
    el.cacheStatusBadge.hidden = false;
  } else {
    el.cacheStatusBadge.hidden = true;
  }

  if (state.isLoading) {
    el.resultsSummary.textContent = `Cargando ${sectionLabel}...`;
    el.catalogGrid.replaceChildren();
    el.emptyState.hidden = true;
    el.pageIndicator.hidden = true;
    el.prevPageBtn.hidden = true;
    el.nextPageBtn.hidden = true;
    return;
  }

  const filtered = filterAndSortCatalog(state.items, {
    category: state.sectionId,
    genres: state.selectedGenres,
    query: state.query,
    sort: state.sort,
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;

  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  const hasFilters = state.selectedGenres.length > 0 || state.query.trim() !== '';
  el.resetFiltersBtn.hidden = !hasFilters;

  el.resultsSummary.textContent =
    filtered.length === 1
      ? `1 título en ${sectionLabel}`
      : `${filtered.length.toLocaleString('es-CO')} títulos en ${sectionLabel}`;

  el.emptyState.hidden = filtered.length > 0;
  const showPagination = filtered.length > PAGE_SIZE;
  el.pageIndicator.hidden = !showPagination;
  el.prevPageBtn.hidden = !showPagination;
  el.nextPageBtn.hidden = !showPagination;
  el.pageIndicator.textContent = `Página ${state.page} de ${totalPages}`;
  el.prevPageBtn.disabled = state.page <= 1;
  el.nextPageBtn.disabled = state.page >= totalPages;

  const fragment = document.createDocumentFragment();

  for (const item of pageItems) {
    const card = document.createElement('article');
    card.className = 'card';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'card-trigger';
    trigger.addEventListener('click', () => openDetailModal(item));

    const posterWrap = document.createElement('div');
    posterWrap.className = 'card-poster-wrap';

    const img = document.createElement('img');
    img.className = 'card-poster';
    img.src = item.poster || 'assets/poster-fallback.svg';
    img.alt = `Carátula de ${item.title}`;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', () => {
      if (img.naturalWidth > img.naturalHeight * 1.35) {
        img.classList.add('is-landscape-fit');
      }
    });
    img.addEventListener('error', () => {
      if (!img.dataset.fallbackApplied) {
        img.dataset.fallbackApplied = '1';
        img.src = 'assets/poster-fallback.svg';
      }
    });
    posterWrap.appendChild(img);

    if (item.rating !== null) {
      const ratingEl = document.createElement('span');
      ratingEl.className = 'card-rating';
      ratingEl.textContent = `★ ${item.rating.toFixed(1)}`;
      posterWrap.appendChild(ratingEl);
    }

    const orderTag = document.createElement('span');
    orderTag.className = 'card-order-tag';
    orderTag.textContent = `#${item.orderIndex}`;
    posterWrap.appendChild(orderTag);

    const body = document.createElement('div');
    body.className = 'card-body';

    const titleEl = document.createElement('h2');
    titleEl.className = 'card-title';
    titleEl.textContent = item.title;

    const subEl = document.createElement('p');
    subEl.className = 'card-sub';
    const subParts = [item.year || item.publishedDate, item.genres.slice(0, 2).join(', ')].filter(Boolean);
    subEl.textContent = subParts.join(' · ') || sectionLabel;

    body.append(titleEl, subEl);
    trigger.append(posterWrap, body);
    card.appendChild(trigger);
    fragment.appendChild(card);
  }

  el.catalogGrid.replaceChildren(fragment);
}

function renderAutoplayTrailer(youtubeId, title) {
  el.trailerContainer.replaceChildren();
  if (!youtubeId) {
    el.trailerSection.hidden = true;
    el.noTrailerHint.textContent = 'Sin tráiler registrado para este título.';
    el.noTrailerHint.hidden = false;
    return;
  }

  if (state.isOffline) {
    el.trailerSection.hidden = true;
    el.noTrailerHint.textContent = 'Sin conexión a internet: el tráiler requiere red, pero la ficha completa está disponible offline.';
    el.noTrailerHint.hidden = false;
    return;
  }

  el.noTrailerHint.hidden = true;
  el.trailerSection.hidden = false;
  const iframe = document.createElement('iframe');
  iframe.className = 'trailer-iframe';
  iframe.src = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`;
  iframe.title = `Tráiler de ${title}`;
  iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
  iframe.allowFullscreen = true;
  el.trailerContainer.appendChild(iframe);
}

function openDetailModal(item) {
  const sectionLabel =
    state.sections.find((s) => s.id === item.category)?.label || item.category;

  el.detailCategoryBadge.textContent = `${sectionLabel} · #${item.orderIndex}`;
  el.detailTitle.textContent = item.title;
  el.detailPoster.referrerPolicy = 'no-referrer';
  el.detailPoster.classList.remove('is-landscape-fit');
  el.detailPoster.src = item.poster || 'assets/poster-fallback.svg';
  el.detailPoster.alt = `Carátula de ${item.title}`;
  el.detailPoster.onload = () => {
    if (el.detailPoster.naturalWidth > el.detailPoster.naturalHeight * 1.35) {
      el.detailPoster.classList.add('is-landscape-fit');
    }
  };
  el.detailPoster.onerror = () => {
    el.detailPoster.src = 'assets/poster-fallback.svg';
  };

  const metaRows = [
    ['Año', item.year ? String(item.year) : item.publishedDate || 'N/D'],
    ['Puntuación', item.rating !== null ? `★ ${item.rating.toFixed(1)} / 10` : 'N/D'],
    ['Formato', item.format || 'Digital / Físico'],
    ['Duración / Peso', item.duration || 'N/D'],
  ];

  const metaFrag = document.createDocumentFragment();
  for (const [label, value] of metaRows) {
    const row = document.createElement('div');
    row.className = 'detail-meta-item';
    const k = document.createElement('span');
    k.textContent = label;
    const v = document.createElement('strong');
    v.textContent = value;
    row.append(k, v);
    metaFrag.appendChild(row);
  }
  el.detailMetaList.replaceChildren(metaFrag);

  const genreFrag = document.createDocumentFragment();
  for (const genre of item.genres) {
    const pill = document.createElement('span');
    pill.className = 'pill';
    pill.textContent = genre;
    genreFrag.appendChild(pill);
  }
  el.detailGenres.replaceChildren(genreFrag);

  el.detailSynopsis.textContent = item.synopsis || 'Sin sinopsis disponible.';

  renderAutoplayTrailer(item.youtubeId, item.title);
  el.detailDialog.showModal();
}

function renderAll() {
  renderCategoryTabs();
  renderGenreChips();
  renderCatalog();
}

function mergeManifestSections(manifestSections) {
  if (!Array.isArray(manifestSections) || manifestSections.length === 0) return;

  const fallbackLocalById = new Map(SITE_CONFIG.sections.map((s) => [s.id, s.localJson]));
  const nextSections = [];
  state.manifestSectionsMap.clear();

  for (const s of manifestSections) {
    if (!s || !s.id) continue;
    // Only show core sections or dynamic sections that actually have items
    const isCore = fallbackLocalById.has(s.id);
    if (!isCore && (!s.total || s.total <= 0)) continue;

    const entry = {
      id: s.id,
      label: s.label || s.id,
      localJson: fallbackLocalById.get(s.id) || '',
    };
    nextSections.push(entry);
    state.manifestSectionsMap.set(s.id, {
      total: Number(s.total || 0),
      topId: String(s.topId || ''),
    });
  }

  if (nextSections.length > 0) {
    state.sections = nextSections;
    renderCategoryTabs();
  }
}

async function prefetchAllSectionsForOffline() {
  if (state.isOffline || !SITE_CONFIG.appsScriptUrl) return;
  let readyCount = 0;

  for (const sec of state.sections) {
    if (state.isOffline) return;
    try {
      const cached = await getCachedSection(sec.id);
      const metaInfo = state.manifestSectionsMap.get(sec.id);
      const sameRev = cached && state.remoteManifestRev && cached.rev === state.remoteManifestRev;
      const sameCount =
        cached &&
        metaInfo &&
        cached.total === metaInfo.total &&
        (!metaInfo.topId || cached.topId === metaInfo.topId);

      // La revisión manda: cualquier edición en el panel la cambia. Conteo/top solo sirven si no hay revisión remota.
      if (!cached || (state.remoteManifestRev ? !sameRev : !sameCount)) {
        await fetchRemoteSectionAndCache(sec.id, cached);
      }
      readyCount += 1;
    } catch {
      // Stop silently on network drop
      return;
    }
  }

  if (!state.isOffline && readyCount === state.sections.length) {
    state.cacheNote = `Offline listo (${readyCount}/${state.sections.length})`;
    renderCatalog();
  }
}

async function syncManifestInBackground() {
  if (!SITE_CONFIG.appsScriptUrl || state.isOffline) return;
  try {
    const res = await fetch(`${SITE_CONFIG.appsScriptUrl}?action=manifest`);
    if (!res.ok) return;
    const manifest = await res.json();
    if (!manifest || !manifest.ok || !Array.isArray(manifest.sections)) return;

    state.remoteManifestRev = String(manifest.rev || '');
    mergeManifestSections(manifest.sections);
    await saveCachedManifest(manifest);

    // If current section came from IndexedDB and remote has newer revision or new items, sync delta/full
    const currentId = state.sectionId;
    const cachedRecord = await getCachedSection(currentId);
    const metaInfo = state.manifestSectionsMap.get(currentId);
    if (cachedRecord && metaInfo) {
      const sameRev = state.remoteManifestRev && cachedRecord.rev === state.remoteManifestRev;
      const sameCountAndTop =
        cachedRecord.total === metaInfo.total &&
        (!metaInfo.topId || cachedRecord.topId === metaInfo.topId);

      if (state.remoteManifestRev ? !sameRev : !sameCountAndTop) {
        await fetchRemoteSectionAndCache(currentId, cachedRecord);
      } else if (state.sectionId === currentId) {
        state.cacheNote = 'Caché al día';
        renderCatalog();
      }
    }

    // Silently pre-sync remaining sections so the entire catalog works if internet drops
    prefetchAllSectionsForOffline();
  } catch {
    // Offline or network hiccup: keep cached manifest silently
  }
}

async function fetchRemoteSectionAndCache(sectionId, cachedRecord) {
  const pageLimit = 1000;
  const knownRev = cachedRecord?.rev || '';
  const revQuery = knownRev ? `&knownRev=${encodeURIComponent(knownRev)}` : '';
  const firstUrl = `${SITE_CONFIG.appsScriptUrl}?seccion=${encodeURIComponent(sectionId)}&page=1&limit=${pageLimit}${revQuery}`;

  const firstRes = await fetch(firstUrl);
  if (!firstRes.ok) throw new Error(`HTTP ${firstRes.status}`);
  const firstData = await firstRes.json();

  if (firstData.unchanged && cachedRecord) {
    state.cacheNote = 'Caché al día';
    if (state.sectionId === sectionId) renderCatalog();
    return cachedRecord.items;
  }

  const remoteRev = String(firstData.rev || state.remoteManifestRev || Date.now());
  const firstItems = (Array.isArray(firstData.items) ? firstData.items : [])
    .map((item, idx) => normalizeCatalogItem(item, idx))
    .filter(Boolean);

  const remoteTotal = Number(firstData.total) || firstItems.length;

  // Incremental delta optimization: if only new items were added at the top (#1..delta), reuse rest from IndexedDB
  if (
    cachedRecord &&
    Array.isArray(cachedRecord.items) &&
    cachedRecord.items.length > 0 &&
    remoteTotal > cachedRecord.total
  ) {
    const delta = remoteTotal - cachedRecord.total;
    const prevTopId = cachedRecord.items[0]?.id;
    if (
      delta > 0 &&
      delta <= firstItems.length &&
      prevTopId &&
      firstItems[delta]?.id === prevTopId
    ) {
      const newTopItems = firstItems.slice(0, delta);
      const shiftedExisting = cachedRecord.items.map((it) => ({
        ...it,
        orderIndex: it.orderIndex + delta,
      }));
      const merged = [...newTopItems, ...shiftedExisting];
      await saveCachedSection(sectionId, {
        rev: remoteRev,
        total: merged.length,
        topId: merged[0]?.id || '',
        items: merged,
      });
      state.sectionCache.set(sectionId, merged);
      if (state.sectionId === sectionId) {
        state.items = merged;
        state.cacheNote = `+${delta} nuevo${delta > 1 ? 's' : ''}`;
        state.isLoading = false;
        renderAll();
      }
      return merged;
    }
  }

  let allCombined = [...firstItems];
  if (remoteTotal > pageLimit) {
    const totalPages = Math.ceil(remoteTotal / pageLimit);
    const pagePromises = [];
    for (let p = 2; p <= totalPages; p += 1) {
      const pUrl = `${SITE_CONFIG.appsScriptUrl}?seccion=${encodeURIComponent(sectionId)}&page=${p}&limit=${pageLimit}`;
      pagePromises.push(fetch(pUrl).then((r) => r.json()));
    }
    const restPages = await Promise.all(pagePromises);
    for (const pageData of restPages) {
      const batch = (Array.isArray(pageData.items) ? pageData.items : [])
        .map((item, idx) => normalizeCatalogItem(item, idx))
        .filter(Boolean);
      allCombined.push(...batch);
    }
  }

  await saveCachedSection(sectionId, {
    rev: remoteRev,
    total: allCombined.length,
    topId: allCombined[0]?.id || '',
    items: allCombined,
  });

  state.sectionCache.set(sectionId, allCombined);
  if (state.sectionId === sectionId) {
    state.items = allCombined;
    state.cacheNote = 'Sincronizado';
    state.isLoading = false;
    renderAll();
  }
  return allCombined;
}

async function loadSection(sectionId) {
  const sectionMeta = state.sections.find((s) => s.id === sectionId) || state.sections[0];
  state.cacheNote = '';

  if (state.sectionCache.has(sectionMeta.id)) {
    state.items = state.sectionCache.get(sectionMeta.id);
    state.isLoading = false;
    renderAll();
    return;
  }

  // 1. Try instant local IndexedDB read first
  const cachedRecord = await getCachedSection(sectionMeta.id);
  if (cachedRecord && Array.isArray(cachedRecord.items) && cachedRecord.items.length > 0) {
    state.sectionCache.set(sectionMeta.id, cachedRecord.items);
    state.items = cachedRecord.items;
    state.isLoading = false;
    state.cacheNote = 'Caché local';
    renderAll();

    if (SITE_CONFIG.appsScriptUrl) {
      const metaInfo = state.manifestSectionsMap.get(sectionMeta.id);
      const revMatches = state.remoteManifestRev && cachedRecord.rev === state.remoteManifestRev;
      const countAndTopMatch =
        metaInfo &&
        cachedRecord.total === metaInfo.total &&
        (!metaInfo.topId || cachedRecord.topId === metaInfo.topId);

      if (state.remoteManifestRev ? revMatches : countAndTopMatch) {
        state.cacheNote = 'Caché al día';
        renderCatalog();
        return;
      }

      fetchRemoteSectionAndCache(sectionMeta.id, cachedRecord).catch(() => {});
    }
    return;
  }

  // 2. Nothing in IndexedDB yet: show loading and fetch from Apps Script or local JSON fallback
  state.isLoading = true;
  renderAll();

  try {
    if (SITE_CONFIG.appsScriptUrl) {
      await fetchRemoteSectionAndCache(sectionMeta.id, null);
      return;
    }
  } catch {
    // Fallback below
  }

  if (sectionMeta.localJson) {
    try {
      const res = await fetch(sectionMeta.localJson);
      const data = await res.json();
      const rawItems = Array.isArray(data) ? data : data.items || [];
      const normalized = rawItems
        .map((item, idx) => normalizeCatalogItem(item, idx))
        .filter(Boolean);
      state.sectionCache.set(sectionMeta.id, normalized);
      state.items = normalized;
    } catch {
      state.items = [];
    }
  } else {
    state.items = [];
  }

  state.isLoading = false;
  renderAll();
}

function bindEvents() {
  el.searchInput.addEventListener('input', () => {
    state.query = el.searchInput.value;
    state.page = 1;
    el.clearSearchBtn.hidden = state.query.length === 0;
    renderCatalog();
  });

  el.clearSearchBtn.addEventListener('click', () => {
    el.searchInput.value = '';
    state.query = '';
    state.page = 1;
    el.clearSearchBtn.hidden = true;
    el.searchInput.focus();
    renderCatalog();
  });

  el.sortSelect.addEventListener('change', () => {
    state.sort = el.sortSelect.value;
    state.page = 1;
    renderCatalog();
  });

  const resetFilters = () => {
    state.selectedGenres = [];
    state.query = '';
    state.page = 1;
    el.searchInput.value = '';
    el.clearSearchBtn.hidden = true;
    renderAll();
  };

  el.resetFiltersBtn.addEventListener('click', resetFilters);
  el.emptyResetBtn.addEventListener('click', resetFilters);

  el.prevPageBtn.addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      renderCatalog();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  el.nextPageBtn.addEventListener('click', () => {
    state.page += 1;
    renderCatalog();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  el.themeToggleBtn.addEventListener('click', toggleColorScheme);
  el.paletteSelect.addEventListener('change', () => applyPalette(el.paletteSelect.value));

  el.mobileMenuBtn?.addEventListener('click', () => {
    const isOpen = el.siteHeader?.classList.contains('is-mobile-menu-open');
    setMobileMenuOpen(!isOpen);
  });

  el.mobileGenresBtn?.addEventListener('click', () => {
    const isOpen = el.bottomGenresBar?.classList.contains('is-mobile-open');
    setMobileGenresOpen(!isOpen);
  });

  el.closeMobileGenresBtn?.addEventListener('click', () => setMobileGenresOpen(false));

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof Node)) return;
    if (el.siteHeader?.classList.contains('is-mobile-menu-open') && !el.siteHeader.contains(target)) {
      setMobileMenuOpen(false);
    }
    if (
      el.bottomGenresBar?.classList.contains('is-mobile-open') &&
      !el.bottomGenresBar.contains(target) &&
      !el.mobileGenresBtn?.contains(target)
    ) {
      setMobileGenresOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    setMobileMenuOpen(false);
    setMobileGenresOpen(false);
  });

  if (!CSS.supports('container-type', 'scroll-state') && el.siteHeader) {
    let lastY = window.scrollY;
    window.addEventListener(
      'scroll',
      () => {
        const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const y = Math.max(0, Math.min(window.scrollY, maxY));
        if (y === lastY) return;
        const hide = y > lastY && y > el.siteHeader.offsetHeight;
        el.siteHeader.classList.toggle('is-scroll-hidden', hide);
        lastY = y;
      },
      { passive: true },
    );
  }

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeUi);
  }

  window.addEventListener('online', () => {
    state.isOffline = false;
    state.cacheNote = 'Conexión restaurada';
    renderCatalog();
    syncManifestInBackground();
  });

  window.addEventListener('offline', () => {
    state.isOffline = true;
    renderCatalog();
  });

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEYS.theme) {
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.content = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'light dark';
      syncThemeUi();
    } else if (e.key === STORAGE_KEYS.palette && e.newValue) {
      applyPalette(e.newValue);
    }
  });
}

async function initApp() {
  applyPalette(readStorage(STORAGE_KEYS.palette, 'ocean'));
  syncThemeUi();
  installObserversAndDialogFallbacks();
  bindEvents();

  const cachedManifest = await getCachedManifest();
  if (cachedManifest && Array.isArray(cachedManifest.sections)) {
    state.remoteManifestRev = String(cachedManifest.rev || '');
    mergeManifestSections(cachedManifest.sections);
  }

  await loadSection(state.sectionId);
  syncManifestInBackground();
  registerServiceWorker();

  // Busca cambios del catálogo al volver a la pestaña y cada 5 minutos (PC de mostrador abierto todo el día).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncManifestInBackground();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') syncManifestInBackground();
  }, 5 * 60 * 1000);
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
}

initApp();
