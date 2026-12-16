// Lays out a game page (/misc/play/): the game and tiles of random games on a
// grid of square cells that spans the window. The page ships only the game
// frame inside #gamepage; the look is in gameframe.css.
(() => {
  const page = document.getElementById("gamepage");
  const frame = document.getElementById("gameframe");
  if (!page || !frame) return;

  const RECENT_KEY = "55gms.recentGames.v1";
  const RECENT_LIMIT = 24;
  const PHONE_WIDTH = 700;
  const STACKED_WIDTH = 1150; // narrower than this, the game takes every column
  const GAME_RATIO = 1.8; // columns of the game for each of its rows
  const GAME_TALL_RATIO = 1.6; // the same, when the window has the height
  const ROWS_UNDER_GAME = 4; // at most: the game stays the main thing
  const SHORT_ROWS = 4;

  const bigTiles = [createTile(true), createTile(true)];
  const tiles = [];
  let queue = null; // games not yet on a tile, once the catalogue is in

  function createTile(big) {
    const tile = document.createElement("a");
    tile.className = "game-tile game-link";
    if (big) {
      tile.hidden = true;
      page.append(tile);
    }
    return tile;
  }

  function setArea(element, area) {
    element.style.gridArea = `${area.row} / ${area.col} / span ${area.rows} / span ${area.cols}`;
  }

  // Tracks which cells are taken while a layout is worked out.
  function createBoard(cols, rows) {
    const used = new Set();
    return {
      // The area, or null when it leaves the grid or overlaps something.
      take(col, row, width, height, lastRow = rows) {
        if (col < 1 || row < 1) return null;
        if (col + width - 1 > cols || row + height - 1 > lastRow) return null;
        const cells = [];
        for (let r = row; r < row + height; r++) {
          for (let c = col; c < col + width; c++) {
            if (used.has(`${r},${c}`)) return null;
            cells.push(`${r},${c}`);
          }
        }
        cells.forEach((cell) => used.add(cell));
        return { col, row, cols: width, rows: height };
      },
      free: () => cols * rows - used.size,
    };
  }

  // The cell size that fills the width exactly. A stacked page scrolls, so
  // only the width counts; otherwise, of the sizes in range, the one whose
  // rows leave the least of the window's height unused.
  function pickCells(inner, height, gap, stacked) {
    const cellFor = (cols) =>
      Math.floor(((inner - gap * (cols - 1)) / cols) * 100) / 100;
    if (stacked) {
      const cols = Math.max(3, Math.round((inner + gap) / (86 + gap)));
      return { cols, cell: cellFor(cols), rows: 0 };
    }
    let best = null;
    for (let cols = Math.floor((inner + gap) / (84 + gap)); cols >= 6; cols--) {
      const cell = cellFor(cols);
      if (best && cell > 122) break;
      const rows = Math.max(0, Math.floor((height + gap) / (cell + gap)));
      const spare = Math.abs(height - (rows * (cell + gap) - gap));
      if (!best || spare < best.spare) best = { cols, cell, rows, spare };
    }
    return best || { cols: 6, cell: cellFor(6), rows: 0 };
  }

  function arrange(width) {
    const phone = width < PHONE_WIDTH;
    const stacked = width < STACKED_WIDTH;
    const gap = phone ? 10 : 14;
    const pad = phone ? 12 : 20;
    page.style.setProperty("--pad", `${pad}px`);
    const top = page.getBoundingClientRect().top + window.scrollY + pad;
    const height = window.innerHeight - top - pad;
    const {
      cols,
      cell,
      rows: fitRows,
    } = pickCells(width - pad * 2, height, gap, stacked);

    const big = [null, null];
    let game;
    let rows;
    let board;

    if (stacked) {
      const gameRows = Math.max(3, Math.round(cols * 0.5));
      rows = gameRows + 2;
      board = createBoard(cols, rows);
      game = board.take(1, 1, cols, gameRows);
      big[0] = board.take(1, gameRows + 1, 2, 2);
    } else {
      const middle = Math.max(6, Math.round(cols * 0.68));
      const gameRows = Math.min(
        Math.max(3, Math.round(middle / GAME_TALL_RATIO)),
        Math.max(3, fitRows > SHORT_ROWS ? fitRows - 1 : fitRows),
      );
      let gameCols = Math.min(
        middle,
        Math.max(4, Math.round(gameRows * GAME_RATIO)),
      );
      if ((cols - gameCols) % 2 && gameCols < middle) gameCols++;
      const leftCols = Math.floor((cols - gameCols) / 2);
      rows = Math.min(
        Math.max(fitRows, gameRows + 1),
        gameRows + ROWS_UNDER_GAME,
      );
      board = createBoard(cols, rows);
      const gameCol = leftCols + 1;
      game = board.take(gameCol, 1, gameCols, gameRows);
      const spots = [
        [1, 1],
        [cols - 1, 1],
        [1, gameRows + 1],
        [cols - 1, gameRows + 1],
        [gameCol, gameRows + 1],
        [gameCol + 2, gameRows + 1],
      ];
      for (const [col, row] of spots) {
        const slot = big.indexOf(null);
        if (slot === -1) break;
        big[slot] = board.take(col, row, 2, 2);
      }
    }

    page.style.setProperty("--cols", cols);
    page.style.setProperty("--cell", `${cell}px`);
    page.style.setProperty("--gap", `${gap}px`);
    page.classList.add("is-laid-out");

    setArea(frame, game);
    // 1vw, as the bar and the border were drawn before the grid.
    const unit = Math.max(width / 100, phone ? 8 : 10);
    frame.style.setProperty("--u", `${unit}px`);

    bigTiles.forEach((tile, index) => {
      tile.hidden = !big[index];
      if (big[index]) setArea(tile, big[index]);
    });

    fill(board.free());
  }

  function layout() {
    // Laying out can add or drop the page's scrollbar, which changes the
    // width, so a second pass settles it.
    for (let pass = 0; pass < 2; pass++) {
      const width = document.documentElement.clientWidth;
      arrange(width);
      if (document.documentElement.clientWidth === width) break;
    }
  }

  function fill(count) {
    while (tiles.length > count) {
      const tile = tiles.pop();
      if (tile.game) queue?.push(tile.game);
      tile.remove();
    }
    while (tiles.length < count) {
      const tile = createTile(false);
      tiles.push(tile);
      page.append(tile);
    }
    if (!queue) return;
    bigTiles.forEach((tile) => {
      if (!tile.hidden) show(tile, true);
    });
    tiles.forEach((tile) => show(tile, false));
  }

  function gameLink(game) {
    if (game.url) return game.url;
    const folder = game.image.split("/").filter(Boolean).at(-2);
    return `/misc/play/?title=${encodeURIComponent(
      game.name,
    )}&author=${encodeURIComponent(game.author)}&link=${encodeURIComponent(
      folder,
    )}`;
  }

  function show(tile, big) {
    if (tile.game || !queue.length) return;
    // A big tile has room for a clip, so it takes a game that has one.
    const index = big
      ? Math.max(
          0,
          queue.findIndex((g) => g.preview),
        )
      : 0;
    const [game] = queue.splice(index, 1);
    tile.game = game;
    tile.href = gameLink(game);
    tile.setAttribute("aria-label", `Play ${game.name}`);
    // hover-preview.js plays this clip while the pointer rests on the tile.
    if (game.preview) tile.dataset.preview = game.preview;

    const image = document.createElement("img");
    image.alt = "";
    image.decoding = "async";
    image.src = game.image;
    const label = document.createElement("span");
    label.className = "game-tile-name";
    label.textContent = game.name;
    tile.replaceChildren(image, label);

    tile.addEventListener("click", () => {
      recordGamePlayed(game);
      if (game.alert) window.alert(game.alert);
    });
  }

  // Same list and ids as the games page, so a game opened from a tile shows up
  // under Recently Played there.
  function recordGamePlayed(game) {
    const id = `${game.name}|${game.url || game.image || game.author || ""}`;
    try {
      const stored = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      const recent = Array.isArray(stored) ? stored : [];
      localStorage.setItem(
        RECENT_KEY,
        JSON.stringify(
          [id, ...recent.filter((item) => item !== id)].slice(0, RECENT_LIMIT),
        ),
      );
    } catch {}
  }

  async function readCatalogue(response) {
    const text = (await response.text()).trim();
    if (text[0] === "[" || text[0] === "{") return JSON.parse(text);
    const raw = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = new Uint8Array(raw.length - 16);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = raw.charCodeAt(i + 16) ^ raw.charCodeAt(i % 16);
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  // Only games that open on a game page: no proxied games or outside links,
  // and not the game being played.
  function playable(game) {
    if (!game?.name || !game.image || game.usesProxy) return false;
    if (game.url ? !game.url.startsWith("/misc/play/") : !game.author) {
      return false;
    }
    return new URLSearchParams(location.search).get("title") !== game.name;
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  layout();
  let resizeFrame = 0;
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(layout);
  });

  // The shared play page names its game by title; its cover is the one the
  // catalogue gives that game, else the page's fallback.
  function showCover(games) {
    const icon = document.querySelector("#gameframe .gameicon");
    if (!icon || icon.getAttribute("src")) return;
    const title = new URLSearchParams(location.search).get("title");
    const game = games.find((item) => item?.name === title && item.image);
    const src = game?.image || icon.dataset.fallback;
    if (src) icon.src = src;
  }

  fetch("/assets/json/load/g.json")
    .then((response) => {
      if (!response.ok) throw new Error(`Catalogue: ${response.status}`);
      return readCatalogue(response);
    })
    .then((games) => {
      showCover(games);
      queue = shuffle(games.filter(playable));
      layout();
    })
    .catch((error) => {
      showCover([]);
      console.error("Could not load more games", error);
    });
})();
