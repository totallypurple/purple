import { cp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const BUILT_STATIC = path.join(ROOT, "dist/current/static");
const PUBLIC = path.join(ROOT, "public");
const FUNCTION_PAGES = path.join(ROOT, "vercel-pages");
const EXTRA_PAGES = [
  "assets/404/loading.html",
  "misc/krillion/party/room.html",
];

async function copyPage(sourceRoot, destinationRoot, relativePath) {
  const source = path.join(sourceRoot, relativePath);
  const destination = path.join(destinationRoot, relativePath);
  await mkdir(path.dirname(destination), { recursive: true });
  await cp(source, destination, { dereference: true });
}

async function main() {
  await rm(PUBLIC, { recursive: true, force: true });
  await rm(FUNCTION_PAGES, { recursive: true, force: true });
  await cp(BUILT_STATIC, PUBLIC, { recursive: true, dereference: true });
  await mkdir(FUNCTION_PAGES, { recursive: true });

  const topLevelFiles = await readdir(BUILT_STATIC, {
    withFileTypes: true,
  });
  for (const entry of topLevelFiles) {
    if (entry.isFile() && /\.html?$/i.test(entry.name)) {
      await copyPage(BUILT_STATIC, FUNCTION_PAGES, entry.name);
    }
  }
  for (const page of EXTRA_PAGES) {
    await copyPage(BUILT_STATIC, FUNCTION_PAGES, page);
  }

  const miscEntries = await readdir(path.join(BUILT_STATIC, "misc"), {
    withFileTypes: true,
  });
  const gameFolders = miscEntries
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map((entry) => entry.name);
  await writeFile(
    path.join(FUNCTION_PAGES, "misc-folders.json"),
    JSON.stringify(gameFolders),
  );

  console.log(
    `[vercel] prepared ${PUBLIC} for CDN hosting and ${FUNCTION_PAGES} for the function`,
  );
}

main().catch((error) => {
  console.error("[vercel] failed to prepare deployment files:", error);
  process.exitCode = 1;
});
