import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STATIC = path.join(ROOT, "static");
const AD_SLOT =
  /^[ \t]*<div class="site-ad[^"]*"[^>]*>[\s\S]*?<div\b[^>]*\bdata-55gms-ad\b[^>]*><\/div>[\s\S]*?<\/div>[ \t]*/gm;
const AD_SDK =
  /^[ \t]*<script\b(?=[^>]*\bsrc=["'][^"']*\/gms-ads@[^"']*\/embed\/dist\/sdk(?:\.min)?\.js["'])[^>]*>[\s\S]*?<\/script>[ \t]*/gim;
const AD_VERIFICATION =
  /^[ \t]*<meta\b(?=[^>]*\bname=["']purpleads-verification["'])[^>]*\/?>[ \t]*/gim;

let pagesChanged = 0;
let slotsRemoved = 0;
let sdkTagsRemoved = 0;

async function visit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await visit(file);
      continue;
    }
    if (!entry.isFile() || !/\.html?$/i.test(entry.name)) continue;

    const bytes = await readFile(file);
    let html;
    try {
      html = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      continue;
    }

    const slots = [...html.matchAll(AD_SLOT)].length;
    const sdkTags = [...html.matchAll(AD_SDK)].length;
    const clean = html
      .replace(AD_SLOT, "")
      .replace(AD_SDK, "")
      .replace(AD_VERIFICATION, "");
    if (clean === html) continue;

    await writeFile(file, clean);
    pagesChanged += 1;
    slotsRemoved += slots;
    sdkTagsRemoved += sdkTags;
  }
}

await visit(STATIC);
console.log(
  `Removed ${slotsRemoved} ad slots and ${sdkTagsRemoved} rewarded-ad SDK tags from ${pagesChanged} pages.`,
);
