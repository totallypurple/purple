import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import express from "express";
import { mountGameAssetFallback } from "../utils/gameAssets.js";

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve(server.address().port);
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

test("game asset fallback uses its folder manifest without bundling game folders", async () => {
  const staticRoot = await mkdtemp(path.join(os.tmpdir(), "purple-vercel-"));
  const previousBase = process.env.GAME_ASSETS_BASE;
  const upstream = createServer((req, res) => {
    if (req.url === "/allowed/asset.js") {
      res.setHeader("Content-Type", "application/javascript");
      res.end("window.assetAvailable = true;");
      return;
    }
    res.writeHead(404).end();
  });
  let appServer;

  try {
    await writeFile(
      path.join(staticRoot, "misc-folders.json"),
      JSON.stringify(["allowed"]),
    );
    const upstreamPort = await listen(upstream);
    process.env.GAME_ASSETS_BASE = `http://127.0.0.1:${upstreamPort}/`;

    const app = express();
    mountGameAssetFallback(app, staticRoot);
    app.use((req, res) => res.sendStatus(404));
    appServer = createServer(app);
    const appPort = await listen(appServer);

    const response = await fetch(
      `http://127.0.0.1:${appPort}/misc/allowed/asset.js`,
    );
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "window.assetAvailable = true;");

    const missing = await fetch(
      `http://127.0.0.1:${appPort}/misc/not-allowed/asset.js`,
    );
    assert.equal(missing.status, 404);
  } finally {
    if (previousBase === undefined) delete process.env.GAME_ASSETS_BASE;
    else process.env.GAME_ASSETS_BASE = previousBase;
    if (appServer?.listening) await close(appServer);
    if (upstream.listening) await close(upstream);
    await rm(staticRoot, { recursive: true, force: true });
  }
});
