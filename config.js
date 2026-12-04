export const SITE_CONFIG = {
  // URL /exec de la Web App de Google Apps Script (solo lectura).
  // Si falla la red o está vacía, usa el respaldo local en exports/*.json.
  appsScriptUrl:
    'https://script.google.com/macros/s/AKfycbwYqLFRSyHfEUht6HLeWwKwEZFzQMOCYAnq_iEtIeH-s7bMWfkhuZ6gGgnW_1DC2oCWSw/exec',
  sections: [
    { id: 'Películas DVD', label: 'Películas', localJson: 'exports/peliculas-dvd.json' },
    { id: 'Series TV', label: 'Series', localJson: 'exports/series-tv.json' },
    { id: 'Series Anime', label: 'Anime', localJson: 'exports/series-anime.json' },
    { id: 'Juegos PC', label: 'Juegos PC', localJson: 'exports/juegos-pc.json' },
    { id: 'Juegos PSP', label: 'PSP', localJson: 'exports/juegos-psp.json' },
    { id: 'Xbox 360', label: 'Xbox 360', localJson: 'exports/xbox-360.json' },
  ],
};
