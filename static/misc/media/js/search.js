async function searchMedia(searchQuery) {
  const bigDiv = document.getElementById("bigDiv");
  if (!bigDiv) return;

  const resultsContainer = document.createElement("div");
  resultsContainer.id = "search-results";
  resultsContainer.className = "media-grid search-results-container";
  showMediaMessage(resultsContainer, "Searching...", "media-loading");
  bigDiv.replaceChildren(resultsContainer);

  try {
    const encodedSearch = encodeURIComponent(searchQuery);
    const tmdbUrl = `https://api.themoviedb.org/3/search/multi?api_key=9a2954cb0084e80efa20b3729db69067&language=en-US&query=${encodedSearch}&page=1&include_adult=false`;
    const viaServer = !(await checkTmdbAccess());
    const requestUrl = viaServer
      ? `/api/music/url=${encodeURIComponent(tmdbUrl)}`
      : tmdbUrl;
    const response = await fetch(requestUrl);
    if (!response.ok) throw new Error(`TMDB returned HTTP ${response.status}`);

    const data = await response.json();
    resultsContainer.replaceChildren();
    const results = Array.isArray(data.results) ? data.results : [];
    let rendered = 0;
    for (const result of results) {
      if (renderMediaCard(result, resultsContainer, viaServer)) rendered++;
    }

    if (!rendered) showMediaMessage(resultsContainer, "No results found.", "no-results");
  } catch (error) {
    console.error("[Media] Could not load search results.", error);
    showMediaMessage(
      resultsContainer,
      "Search results could not be loaded. Please try again.",
      "media-error",
    );
  }
}

document.addEventListener("DOMContentLoaded", () => {
  let cooldown = false;
  const searchbar = document.querySelector('input[tag="searchbar"]');
  const cooldownNotice = document.getElementById("cooldownNotice");
  if (!searchbar || !cooldownNotice) return;

  searchbar.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    if (cooldown) {
      cooldownNotice.style.display = "block";
      return;
    }

    const searchQuery = searchbar.value.trim();
    if (!searchQuery) return;

    searchMedia(searchQuery);
    cooldownNotice.style.display = "none";
    cooldown = true;
    setTimeout(() => {
      cooldown = false;
      cooldownNotice.style.display = "none";
    }, 2000);
  });
});

document.addEventListener("keydown", (event) => {
  const searchbar = document.querySelector('input[tag="searchbar"]');
  if (!searchbar || event.defaultPrevented) return;
  if (
    event.key.length !== 1 ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  ) {
    return;
  }

  if (document.activeElement === searchbar) return;
  searchbar.focus();
  searchbar.value += event.key;
  event.preventDefault();
});
