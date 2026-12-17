import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "check-encoding.mjs");

function runGuard(root) {
  return spawnSync(process.execPath, [SCRIPT, root], { encoding: "utf8" });
}

test("encoding guard passes for BOM-free files", () => {
  const root = mkdtempSync(join(tmpdir(), "encoding-guard-ok-"));
  try {
    writeFileSync(join(root, "package.json"), '{\n  "name": "ok"\n}\n', "utf8");
    const result = runGuard(root);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /no UTF-8 BOM found/i);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("encoding guard fails when a UTF-8 BOM is present", () => {
  const root = mkdtempSync(join(tmpdir(), "encoding-guard-bom-"));
  try {
    const bom = Buffer.from([0xef, 0xbb, 0xbf]);
    writeFileSync(join(root, "package.json"), Buffer.concat([bom, Buffer.from("{}")]));
    const result = runGuard(root);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /UTF-8 BOM detected/i);
    assert.match(result.stderr, /package\.json/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
