#!/usr/bin/env node
/**
 * patch-linux-window-compat.js — Avoid transparent primary windows on Linux
 *
 * Some Linux compositors render transparent Electron top-level windows with
 * flicker / overlap artifacts even though screenshots look correct. Patch the
 * window backdrop strategy so regular Linux windows use an opaque background,
 * while overlay-style windows remain transparent.
 */
const fs = require("fs");
const { locateBundles, relPath } = require("./patch-util");

const TARGET =
  "function Tq({platform:e,appearance:t,opaqueWindowsEnabled:n,prefersDarkColors:r}){return n&&!Sq(t)&&(e===`darwin`||e===`win32`)?{backgroundColor:r?rq:iq,backgroundMaterial:e===`win32`?`none`:null}:e===`win32`&&!Sq(t)?{backgroundColor:nq,backgroundMaterial:`mica`}:{backgroundColor:nq,backgroundMaterial:null}}";

const REPLACEMENT =
  "function Tq({platform:e,appearance:t,opaqueWindowsEnabled:n,prefersDarkColors:r}){return n&&!Sq(t)&&(e===`darwin`||e===`win32`)?{backgroundColor:r?rq:iq,backgroundMaterial:e===`win32`?`none`:null}:e===`linux`&&!Sq(t)?{backgroundColor:r?rq:iq,backgroundMaterial:null}:e===`win32`&&!Sq(t)?{backgroundColor:nq,backgroundMaterial:`mica`}:{backgroundColor:nq,backgroundMaterial:null}}";

function main() {
  const args = process.argv.slice(2);
  const platform = args.find((arg) => ["mac-arm64", "mac-x64", "win"].includes(arg));

  const bundles = locateBundles({
    dir: "build",
    pattern: /^main(-[^.]+)?\.js$/,
    platform,
  });

  if (bundles.length === 0) {
    console.error("[x] No main bundle found");
    process.exit(1);
  }

  let patchedFiles = 0;

  for (const bundle of bundles) {
    const source = fs.readFileSync(bundle.path, "utf-8");
    console.log(`\n-- [${bundle.platform}] ${relPath(bundle.path)}`);

    if (source.includes("e===`linux`&&!Sq(t)?{backgroundColor:r?rq:iq,backgroundMaterial:null}")) {
      console.log("   [ok] Linux window compatibility already patched");
      continue;
    }

    if (!source.includes(TARGET)) {
      console.log("   [!] Window backdrop function signature not found");
      continue;
    }

    fs.writeFileSync(bundle.path, source.replace(TARGET, REPLACEMENT), "utf-8");
    patchedFiles++;
    console.log("   [ok] Linux non-overlay windows now use opaque backgrounds");
  }

  if (patchedFiles === 0) {
    process.exitCode = 1;
  }
}

main();
