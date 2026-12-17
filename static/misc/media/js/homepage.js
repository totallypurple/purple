const TMDB_API = "https://api.themoviedb.org/3";
const TMDB_KEY = "9a2954cb0084e80efa20b3729db69067";
const titlePages = new Map();

async function fetchMedia(url) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (response.ok) return { response, viaServer: false };
  } catch {
    // Retry through the same-origin proxy when TMDB is blocked or unavailable.
  }

  const proxied = `/api/music/url=${encodeURIComponent(url)}`;
  response = await fetch(proxied, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`TMDB returned HTTP ${response.status}`);
  return { response, viaServer: true };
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
    const posterUrl = `https://image.tmdb.org/t/p/w342/${movie.poster_path}`;
    const image = document.createElement("img");
    image.loading = "lazy";
    image.decoding = "async";
    image.alt = `${title} poster`;
    image.src = viaServer
      ? `/api/music/url=${encodeURIComponent(posterUrl)}`
      : posterUrl;
    image.addEventListener("error", () => {
      if (!viaServer && !image.dataset.proxyRetried) {
        image.dataset.proxyRetried = "true";
        image.src = `/api/music/url=${encodeURIComponent(posterUrl)}`;
        return;
      }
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

async function loadTitles(url, containerId, append = false) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const state = titlePages.get(containerId) || { page: 0 };
  const page = append ? state.page + 1 : 1;
  const moreButton = document.querySelector(`[data-load-more="${containerId}"]`);
  if (!append) showMediaMessage(container, "Loading titles...", "media-loading");
  if (moreButton) {
    moreButton.disabled = true;
    moreButton.textContent = "Loading…";
  }

  try {
    const pagedUrl = new URL(url);
    pagedUrl.searchParams.set("page", String(page));
    const { response, viaServer } = await fetchMedia(pagedUrl.toString());
    const data = await response.json();
    const titles = Array.isArray(data.results) ? data.results : [];
    if (!append) container.replaceChildren();
    let rendered = 0;
    for (const title of titles) {
      if (renderMediaCard(title, container, viaServer)) rendered++;
    }
    if (!rendered && !append)
      showMediaMessage(container, "No titles found.", "no-results");
    state.page = page;
    titlePages.set(containerId, state);
    if (moreButton) {
      const hasMore = page < (Number(data.total_pages) || 1);
      moreButton.hidden = !hasMore;
      moreButton.textContent = containerId === "movie-container"
        ? "Load more movies"
        : containerId === "tv-container"
          ? "Load more shows"
          : "Load more";
    }
  } catch (error) {
    console.error(`[Media] Could not load ${containerId}.`, error);
    if (!append)
      showMediaMessage(
        container,
        "Titles could not be loaded. Please try again later.",
        "media-error",
      );
    if (moreButton) {
      moreButton.hidden = false;
      moreButton.textContent = "Couldn't load more — try again";
      if (!append) moreButton.textContent = "Retry loading titles";
    }
  } finally {
    if (moreButton) moreButton.disabled = false;
  }
}

function displayPopular() {
  return loadTitles(
    `${TMDB_API}/trending/all/week?api_key=${TMDB_KEY}`,
    "game-container",
  );
}

function displayMovies() {
  return loadTitles(
    `${TMDB_API}/movie/popular?language=en-US&api_key=${TMDB_KEY}`,
    "movie-container",
  );
}

function displayTV() {
  return loadTitles(
    `${TMDB_API}/tv/popular?language=en-US&api_key=${TMDB_KEY}`,
    "tv-container",
  );
}

document.addEventListener("DOMContentLoaded", async () => {
  for (const button of document.querySelectorAll("[data-load-more]")) {
    button.addEventListener("click", () =>
      loadTitles(
        button.dataset.loadMore === "movie-container"
          ? `${TMDB_API}/movie/popular?language=en-US&api_key=${TMDB_KEY}`
          : button.dataset.loadMore === "tv-container"
            ? `${TMDB_API}/tv/popular?language=en-US&api_key=${TMDB_KEY}`
            : `${TMDB_API}/trending/all/week?api_key=${TMDB_KEY}`,
        button.dataset.loadMore,
        Boolean(titlePages.get(button.dataset.loadMore)?.page),
      ),
    );
  }

  await Promise.all([
    displayPopular(),
    displayMovies(),
    displayTV(),
  ]);
});
