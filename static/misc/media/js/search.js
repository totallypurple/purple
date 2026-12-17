let searchRequest = 0;
let nextSearchPage = 1;

async function searchMedia(searchQuery, page = 1, append = false) {
  const request = ++searchRequest;
  const bigDiv = document.getElementById("bigDiv");
  if (!bigDiv) return;

  let resultsContainer = document.getElementById("search-results");
  let moreButton = bigDiv.querySelector(".search-load-more");
  if (!append) {
    nextSearchPage = 1;
    resultsContainer = document.createElement("div");
    resultsContainer.id = "search-results";
    resultsContainer.className = "media-grid search-results-container";
    showMediaMessage(resultsContainer, "Searching...", "media-loading");
    moreButton = document.createElement("button");
    moreButton.className = "load-more search-load-more";
    moreButton.type = "button";
    moreButton.textContent = "Load more search results";
    moreButton.hidden = true;
    moreButton.addEventListener("click", () =>
      searchMedia(searchQuery, nextSearchPage, true),
    );
    bigDiv.replaceChildren(resultsContainer, moreButton);
  }
  if (!resultsContainer || !moreButton) return;
  moreButton.disabled = true;
  moreButton.textContent = "Loading…";

  try {
    const encodedSearch = encodeURIComponent(searchQuery);
    const tmdbUrl = `https://api.themoviedb.org/3/search/multi?api_key=9a2954cb0084e80efa20b3729db69067&language=en-US&query=${encodedSearch}&page=${page}&include_adult=false`;
    const { response, viaServer } = await fetchMedia(tmdbUrl);

    const data = await response.json();
    if (request !== searchRequest) return;
    resultsContainer
      .querySelectorAll(".media-loading, .media-error")
      .forEach((message) => message.remove());
    if (!append || page === 1) resultsContainer.replaceChildren();
    const results = Array.isArray(data.results) ? data.results : [];
    let rendered = 0;
    for (const result of results) {
      if (renderMediaCard(result, resultsContainer, viaServer)) rendered++;
    }

    if (!rendered) showMediaMessage(resultsContainer, "No results found.", "no-results");
    nextSearchPage = page + 1;
    moreButton.hidden = page >= (Number(data.total_pages) || 1);
    moreButton.textContent = "Load more search results";
  } catch (error) {
    if (request !== searchRequest) return;
    console.error("[Media] Could not load search results.", error);
    const message = document.createElement("p");
    message.className = "media-error";
    message.textContent = "Search results could not be loaded. Please try again.";
    if (page === 1) resultsContainer.replaceChildren(message);
    else resultsContainer.append(message);
    moreButton.hidden = false;
    moreButton.textContent = "Retry search";
  } finally {
    moreButton.disabled = false;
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
