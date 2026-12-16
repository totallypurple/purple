let tmdbAccessible = null;
const CACHE_KEY = "tmdb_accessibility";
const CACHE_DURATION = 30 * 24 * 60 * 60 * 1000;

async function checkTmdbAccess() {
  if (tmdbAccessible !== null) return tmdbAccessible;

  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (
      cached &&
      Number.isFinite(cached.timestamp) &&
      Date.now() - cached.timestamp < CACHE_DURATION
    ) {
      tmdbAccessible = Boolean(cached.value);
      return tmdbAccessible;
    }
  } catch {
    // Storage can be unavailable in private browsing; probe the API instead.
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1500);
  try {
    const [apiResponse, imageResponse] = await Promise.all([
      fetch(
        "https://api.themoviedb.org/3/configuration?api_key=9a2954cb0084e80efa20b3729db69067",
        { method: "HEAD", signal: controller.signal },
      ),
      fetch("https://image.tmdb.org/t/p/w92/q6y0Go1tsGEsmtFryDOJo3dEmqu.jpg", {
        method: "HEAD",
        signal: controller.signal,
      }),
    ]);
    tmdbAccessible = apiResponse.ok && imageResponse.ok;
  } catch {
    console.info("[Media] Direct TMDB access unavailable; using the site proxy.");
    tmdbAccessible = false;
  } finally {
    clearTimeout(timeoutId);
  }

  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ value: tmdbAccessible, timestamp: Date.now() }),
    );
  } catch {
    // The result remains available for this page even if it cannot be cached.
  }

  return tmdbAccessible;
}

function renderMediaCard(movie, container, viaServer = false) {
  if (!movie || movie.id == null) return false;
  if (movie.media_type && !["movie", "tv"].includes(movie.media_type))
    return false;

  const type =
    movie.media_type === "tv" || (!movie.media_type && movie.first_air_date)
      ? "tv"
      : "movie";
  const title = movie.title || movie.name || "Untitled";
  const card = document.createElement("a");
  card.className = "card";
  card.href = `/misc/media/${type}.html?id=${encodeURIComponent(movie.id)}`;
  card.setAttribute("aria-label", `Watch ${title}`);

  const imageContainer = document.createElement("div");
  imageContainer.className = "image-container";
  if (movie.poster_path) {
    const posterUrl = `https://image.tmdb.org/t/p/w500/${movie.poster_path}`;
    const image = document.createElement("img");
    image.loading = "lazy";
    image.decoding = "async";
    image.alt = `${title} poster`;
    image.src = viaServer
      ? `/api/music/url=${encodeURIComponent(posterUrl)}`
      : posterUrl;
    image.addEventListener("error", () => {
      image.replaceWith(createPosterPlaceholder());
    });
    imageContainer.append(image);
  } else {
    imageContainer.append(createPosterPlaceholder());
  }

  const playButton = document.createElement("span");
  playButton.className = "play-button";
  playButton.setAttribute("aria-hidden", "true");
  imageContainer.append(playButton);

  const itemName = document.createElement("span");
  itemName.className = "item-name";
  itemName.textContent = title;
  imageContainer.append(itemName);

  const rating = Number(movie.vote_average);
  if (movie.vote_average != null && Number.isFinite(rating)) {
    const badge = document.createElement("span");
    badge.className = "rating";
    badge.textContent = `★ ${Math.round(rating * 10) / 10}`;
    imageContainer.append(badge);
  }

  const date = movie.release_date || movie.first_air_date;
  if (date) {
    const year = document.createElement("span");
    year.className = "year";
    year.textContent = date.slice(0, 4);
    imageContainer.append(year);
  }

  card.append(imageContainer);
  container.append(card);
  return true;
}

function createPosterPlaceholder() {
  const placeholder = document.createElement("div");
  placeholder.className = "poster-placeholder";
  placeholder.textContent = "No poster";
  return placeholder;
}

function showMediaMessage(container, message, className) {
  const notice = document.createElement("p");
  notice.className = className;
  notice.textContent = message;
  container.replaceChildren(notice);
}

async function loadTitles(url, containerId, viaServer) {
  const container = document.getElementById(containerId);
  if (!container) return;
  showMediaMessage(container, "Loading titles...", "media-loading");

  try {
    const requestUrl = viaServer
      ? `/api/music/url=${encodeURIComponent(url)}`
      : url;
    const response = await fetch(requestUrl);
    if (!response.ok) throw new Error(`TMDB returned HTTP ${response.status}`);

    const data = await response.json();
    const titles = Array.isArray(data.results) ? data.results : [];
    let rendered = 0;
    for (const title of titles) {
      if (renderMediaCard(title, container, viaServer)) rendered++;
    }
    if (!rendered) showMediaMessage(container, "No titles found.", "no-results");
  } catch (error) {
    console.error(`[Media] Could not load ${containerId}.`, error);
    showMediaMessage(
      container,
      "Titles could not be loaded. Please try again later.",
      "media-error",
    );
  }
}

function displayPopular(viaServer) {
  return loadTitles(
    "https://api.themoviedb.org/3/trending/all/week?api_key=d93115754010beb32ae8956c26dbc590",
    "game-container",
    viaServer,
  );
}

function displayMovies(viaServer) {
  return loadTitles(
    "https://api.themoviedb.org/3/trending/movie/day?language=en-US&api_key=9a2954cb0084e80efa20b3729db69067",
    "movie-container",
    viaServer,
  );
}

function displayTV(viaServer) {
  return loadTitles(
    "https://api.themoviedb.org/3/trending/tv/day?language=en-US&api_key=d93115754010beb32ae8956c26dbc590",
    "tv-container",
    viaServer,
  );
}

document.addEventListener("DOMContentLoaded", async () => {
  const viaServer = !(await checkTmdbAccess());
  await Promise.all([
    displayPopular(viaServer),
    displayMovies(viaServer),
    displayTV(viaServer),
  ]);
});
