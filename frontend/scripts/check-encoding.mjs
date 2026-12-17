#!/usr/bin/env node
/**
 * Lightweight encoding guard for frontend source/config files.
 *
 * Fails when a UTF-8 byte order mark (EF BB BF) is found. BOMs were introduced
 * by Windows PowerShell `Set-Content`/`Out-File` edits and can break tooling.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = resolve(process.argv[2] ?? DEFAULT_ROOT);
const EXCLUDED_DIRS = new Set(["node_modules", ".next", "out", "coverage", ".git"]);
const EXCLUDED_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".map",
  ".db",
  ".sqlite",
]);
const BOM = [0xef, 0xbb, 0xbf];

function hasBom(path) {
  const bytes = readFileSync(path);
  return bytes.length >= 3 && BOM.every((byte, index) => bytes[index] === byte);
}

function walk(directory, offenders) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.has(entry.name)) walk(join(directory, entry.name), offenders);
      continue;
    }
    if (!entry.isFile()) continue;
    if (EXCLUDED_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue;
    const fullPath = join(directory, entry.name);
    if (statSync(fullPath).size < 3) continue;
    if (hasBom(fullPath)) offenders.push(relative(ROOT, fullPath));
  }
}

const offenders = [];
walk(ROOT, offenders);

if (offenders.length > 0) {
  console.error("UTF-8 BOM detected in frontend files:");
  for (const file of offenders) console.error(`  - ${file}`);
  console.error(
    "Remove the BOM and avoid PowerShell Set-Content/Out-File for UTF-8 edits.",
  );
  process.exit(1);
}

console.log("Encoding check passed: no UTF-8 BOM found.");
