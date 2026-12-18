#!/usr/bin/env node
/**
 * FE-013 performance smoke: verifies production build artifacts exist and
 * shared client JS stays within a conservative budget.
 * Run after `next build`.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { fileURLToPath } from "node:url";
const FRONTEND_DIR = fileURLToPath(new URL("..", import.meta.url));
const NEXT_DIR = join(FRONTEND_DIR, ".next");
const BUILD_MANIFEST = join(NEXT_DIR, "build-manifest.json");
const APP_BUILD_MANIFEST = join(NEXT_DIR, "app-build-manifest.json");

const MAX_SHARED_JS_BYTES = 700 * 1024; // conservative smoke budget; current baseline ~460 KB

function fail(message) {
  console.error(`Build size smoke failed: ${message}`);
  process.exit(1);
}

if (!existsSync(BUILD_MANIFEST)) fail(`missing ${BUILD_MANIFEST} (run npm run build first)`);
if (!existsSync(APP_BUILD_MANIFEST)) fail(`missing ${APP_BUILD_MANIFEST} (run npm run build first)`);

const manifest = JSON.parse(readFileSync(BUILD_MANIFEST, "utf8"));
const appManifest = JSON.parse(readFileSync(APP_BUILD_MANIFEST, "utf8"));

const files = [...new Set([...(manifest.rootMainFiles || []), ...(manifest.polyfillFiles || [])])];
if (files.length === 0) fail("no root/polyfill JS files found in build-manifest.json");

let total = 0;
const missing = [];
for (const file of files) {
  const path = join(NEXT_DIR, file);
  if (!existsSync(path)) {
    missing.push(file);
    continue;
  }
  total += statSync(path).size;
}
if (missing.length > 0) fail(`missing build files: ${missing.join(", ")}`);

const pages = Object.keys(appManifest.pages || {});
const requiredPages = [
  "/dashboard/page",
  "/chat/page",
  "/planner/page",
  "/schedule/page",
  "/glossary/page",
  "/settings/page",
];
for (const page of requiredPages) {
  if (!pages.includes(page)) fail(`missing app route in build manifest: ${page}`);
}

if (total > MAX_SHARED_JS_BYTES) {
  fail(
    `shared JS is ${total} bytes (${(total / 1024).toFixed(1)} KB), exceeds budget ${MAX_SHARED_JS_BYTES} bytes`,
  );
}

console.log(
  `Build size smoke passed: ${files.length} shared JS files, ${(total / 1024).toFixed(1)} KB total (budget ${(MAX_SHARED_JS_BYTES / 1024).toFixed(0)} KB).`,
);
