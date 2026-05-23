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

const BACKDROP_FN_RE =
  /function ([A-Za-z0-9_$]+)\(\{platform:([A-Za-z0-9_$]+),appearance:([A-Za-z0-9_$]+),opaqueWindowsEnabled:([A-Za-z0-9_$]+),prefersDarkColors:([A-Za-z0-9_$]+)\}\)\{return \4&&!([A-Za-z0-9_$]+)\(\3\)&&\(\2===`darwin`\|\|\2===`win32`\)\?\{backgroundColor:\5\?([A-Za-z0-9_$]+):([A-Za-z0-9_$]+),backgroundMaterial:\2===`win32`\?`none`:null\}:\2===`win32`&&!\6\(\3\)\?\{backgroundColor:([A-Za-z0-9_$]+),backgroundMaterial:`mica`\}:\{backgroundColor:\9,backgroundMaterial:null\}\}/;

const PATCHED_BACKDROP_FN_RE =
  /function ([A-Za-z0-9_$]+)\(\{platform:([A-Za-z0-9_$]+),appearance:([A-Za-z0-9_$]+),opaqueWindowsEnabled:([A-Za-z0-9_$]+),prefersDarkColors:([A-Za-z0-9_$]+)\}\)\{return \4&&!([A-Za-z0-9_$]+)\(\3\)&&\(\2===`darwin`\|\|\2===`win32`\)\?\{backgroundColor:\5\?([A-Za-z0-9_$]+):([A-Za-z0-9_$]+),backgroundMaterial:\2===`win32`\?`none`:null\}:\2===`linux`&&!\6\(\3\)\?\{backgroundColor:\5\?\7:\8,backgroundMaterial:null\}:\2===`win32`&&!\6\(\3\)\?\{backgroundColor:([A-Za-z0-9_$]+),backgroundMaterial:`mica`\}:\{backgroundColor:\9,backgroundMaterial:null\}\}/;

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
  let handledFiles = 0;

  for (const bundle of bundles) {
    const source = fs.readFileSync(bundle.path, "utf-8");
    console.log(`\n-- [${bundle.platform}] ${relPath(bundle.path)}`);

    if (PATCHED_BACKDROP_FN_RE.test(source)) {
      handledFiles++;
      console.log("   [ok] Linux window compatibility already patched");
      continue;
    }

    const match = source.match(BACKDROP_FN_RE);
    if (!match) {
      console.log("   [!] Window backdrop function signature not found");
      continue;
    }

    const [
      target,
      fnName,
      platformVar,
      appearanceVar,
      opaqueVar,
      darkVar,
      overlayFn,
      darkBg,
      lightBg,
      clearBg,
    ] = match;

    const replacement =
      `function ${fnName}({platform:${platformVar},appearance:${appearanceVar},opaqueWindowsEnabled:${opaqueVar},prefersDarkColors:${darkVar}}){return ` +
      `${opaqueVar}&&!${overlayFn}(${appearanceVar})&&(${platformVar}===\`darwin\`||${platformVar}===\`win32\`)?` +
      `{backgroundColor:${darkVar}?${darkBg}:${lightBg},backgroundMaterial:${platformVar}===\`win32\`?\`none\`:null}:` +
      `${platformVar}===\`linux\`&&!${overlayFn}(${appearanceVar})?` +
      `{backgroundColor:${darkVar}?${darkBg}:${lightBg},backgroundMaterial:null}:` +
      `${platformVar}===\`win32\`&&!${overlayFn}(${appearanceVar})?` +
      `{backgroundColor:${clearBg},backgroundMaterial:\`mica\`}:{backgroundColor:${clearBg},backgroundMaterial:null}}`;

    fs.writeFileSync(bundle.path, source.replace(target, replacement), "utf-8");
    patchedFiles++;
    handledFiles++;
    console.log("   [ok] Linux non-overlay windows now use opaque backgrounds");
  }

  if (handledFiles === 0) {
    process.exitCode = 1;
  }
}

main();
