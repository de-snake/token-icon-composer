#!/usr/bin/env node

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { resolve, dirname, basename } from "path";
import { createInterface } from "readline";

const CANVAS_SIZE = 24;
const MAX_ICONS = 5;
const GITHUB_RAW =
  "https://raw.githubusercontent.com/Gearbox-protocol/static/main/public";
const GITHUB_API =
  "https://api.github.com/repos/Gearbox-protocol/static/contents/public";
const SEARCH_DIRS = ["tokens", "protocols"];
const OUTPUT_DIR = resolve(import.meta.dirname, "outputs");

// --- Available icon index (fetched lazily on first miss) ---

let availableIcons = null;

async function getAvailableIcons() {
  if (availableIcons) return availableIcons;
  availableIcons = [];
  for (const dir of SEARCH_DIRS) {
    try {
      const resp = await fetch(`${GITHUB_API}/${dir}`);
      if (!resp.ok) continue;
      const entries = await resp.json();
      for (const e of entries) {
        if (e.name.endsWith(".svg")) {
          availableIcons.push({ name: e.name.replace(/\.svg$/, ""), dir });
        }
      }
    } catch {
      // skip this directory
    }
  }
  return availableIcons;
}

function suggestNames(query, icons) {
  const q = query.toLowerCase();
  const scored = [];
  for (const icon of icons) {
    const tl = icon.name.toLowerCase();
    if (tl === q) continue;
    if (tl.includes(q)) {
      scored.push(icon);
      continue;
    }
    if (tl.length >= 3 && q.includes(tl)) {
      scored.push(icon);
      continue;
    }
    if (longestCommon(q, tl) >= 3) {
      scored.push(icon);
    }
  }
  scored.sort((a, b) => a.name.length - b.name.length);
  return scored.slice(0, 8);
}

function longestCommon(a, b) {
  let best = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      let len = 0;
      while (i + len < a.length && j + len < b.length && a[i + len] === b[j + len]) len++;
      if (len > best) best = len;
    }
  }
  return best;
}

// --- CLI parsing ---

function printHelp() {
  console.log(`Usage: node compose.mjs [options] <icon1> <icon2> ...

Compose 1-5 token SVGs into a single multi-token icon.
Fetches base icons from GitHub (Gearbox-protocol/static).

Options:
  -l, --layout N    Layout variant (1-5), defaults to icon count
  -n, --name NAME   Output file name (default: icon1_icon2_...iconN)
  -o, --output PATH Output file path (overrides --name)
  -h, --help        Show this help

Examples:
  node compose.mjs eth dai usdc wbtc
  node compose.mjs --name MyPool eth dai usdc wbtc
  node compose.mjs --layout 4 eth dai usdc wbtc
  node compose.mjs -o /tmp/test.svg eth dai
  node compose.mjs wbtc cbbtc /path/to/cbbtc.svg hemibtc`);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  let layout = null;
  let output = null;
  let tokenName = null;
  const names = [];
  const localOverrides = new Map(); // name → file path

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-h" || arg === "--help") {
      printHelp();
      process.exit(0);
    } else if (arg === "-l" || arg === "--layout") {
      layout = Number(args[++i]);
    } else if (arg === "-n" || arg === "--name") {
      tokenName = args[++i];
    } else if (arg === "-o" || arg === "--output") {
      output = args[++i];
    } else if (arg.startsWith("-")) {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    } else if (arg.includes("/")) {
      // File path — associate with matching icon name by basename
      const name = basename(arg, ".svg");
      localOverrides.set(name, resolve(arg));
    } else {
      names.push(arg.replace(/\.svg$/i, ""));
    }
  }

  if (names.length < 1 || names.length > MAX_ICONS) {
    console.error(`Provide 1 to ${MAX_ICONS} icon names.`);
    process.exit(1);
  }

  if (layout !== null) {
    if (!Number.isInteger(layout) || layout < 1 || layout > MAX_ICONS) {
      console.error(`Layout must be an integer 1-${MAX_ICONS}.`);
      process.exit(1);
    }
    if (layout !== names.length) {
      console.error(
        `Layout ${layout} requires exactly ${layout} icons, got ${names.length}.`
      );
      process.exit(1);
    }
  }

  const effectiveLayout = layout ?? names.length;
  const fileName = (tokenName ?? names.join("_")).toLowerCase();
  const defaultOutput = resolve(OUTPUT_DIR, `${fileName}.svg`);

  return { names, layout: effectiveLayout, output: output ? resolve(output) : defaultOutput, localOverrides };
}

// --- Icon fetching ---

function askChoice(name, hasSuggestions) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const hint = hasSuggestions
    ? `Pick a number, enter a file path, or "skip" to abort: `
    : `Enter a file path (or "skip" to abort): `;
  return new Promise((res) => {
    rl.question(hint, (answer) => {
      rl.close();
      res(answer.trim());
    });
  });
}

async function fetchFromGitHub(name, dir) {
  const url = `${GITHUB_RAW}/${dir}/${name}.svg`;
  try {
    const resp = await fetch(url);
    if (resp.ok) {
      const text = await resp.text();
      if (text.includes("<svg")) return { text, source: `${dir}/` };
    }
  } catch {
    // network error
  }
  return null;
}

async function fetchIcon(name, localOverrides) {
  // 0. Check local override
  if (localOverrides.has(name)) {
    const p = localOverrides.get(name);
    if (!existsSync(p)) {
      console.error(`File not found: ${p}`);
      process.exit(1);
    }
    const text = readFileSync(p, "utf-8");
    if (!text.includes("<svg")) {
      console.error(`Not a valid SVG: ${p}`);
      process.exit(1);
    }
    console.log(`  ${name}: loaded from ${p}`);
    return text;
  }

  // 1. Try each search directory on GitHub
  for (const dir of SEARCH_DIRS) {
    const result = await fetchFromGitHub(name, dir);
    if (result) {
      console.log(`  ${name}: fetched from ${result.source}`);
      return result.text;
    }
  }

  // 2. Suggest similar names and prompt
  const icons = await getAvailableIcons();
  const suggestions = suggestNames(name, icons);
  if (suggestions.length > 0) {
    console.log(`  "${name}" not found. Similar icons:`);
    suggestions.forEach((s, i) =>
      console.log(`    ${i + 1}) ${s.name}  (${s.dir}/)`));
  } else {
    console.log(`  "${name}" not found. No similar icons found.`);
  }

  const answer = await askChoice(name, suggestions.length > 0);
  if (answer.toLowerCase() === "skip") {
    console.error("Aborted.");
    process.exit(1);
  }

  // If user picked a number from suggestions, fetch from GitHub
  const num = Number(answer);
  if (suggestions.length > 0 && Number.isInteger(num) && num >= 1 && num <= suggestions.length) {
    const picked = suggestions[num - 1];
    const result = await fetchFromGitHub(picked.name, picked.dir);
    if (result) {
      console.log(`  ${name} → ${picked.name}: fetched from ${result.source}`);
      return result.text;
    }
    console.error(`Failed to fetch ${picked.name} from ${picked.dir}/`);
    process.exit(1);
  }

  // Otherwise treat as local file path
  const p = resolve(answer);
  if (!existsSync(p)) {
    console.error(`File not found: ${p}`);
    process.exit(1);
  }
  const text = readFileSync(p, "utf-8");
  if (!text.includes("<svg")) {
    console.error(`Not a valid SVG: ${p}`);
    process.exit(1);
  }
  console.log(`  ${name}: loaded from ${p}`);
  return text;
}

// --- SVG parsing (regex, no DOM) ---

function parseSvg(svgText, name) {
  const openMatch = svgText.match(/<svg\b[^>]*>/i);
  if (!openMatch) throw new Error(`Invalid SVG: ${name}`);
  const openTag = openMatch[0];

  let viewBox = null;
  const vbMatch = openTag.match(/viewBox=["']([^"']+)["']/i);
  if (vbMatch) {
    viewBox = vbMatch[1];
  } else {
    const wMatch = openTag.match(/width=["']([^"']+)["']/i);
    const hMatch = openTag.match(/height=["']([^"']+)["']/i);
    const w = wMatch ? parseFloat(wMatch[1]) : 24;
    const h = hMatch ? parseFloat(hMatch[1]) : 24;
    viewBox = `0 0 ${w > 0 ? w : 24} ${h > 0 ? h : 24}`;
  }

  const openEnd = svgText.indexOf(">", svgText.indexOf(openMatch[0])) + 1;
  const closeStart = svgText.lastIndexOf("</svg>");
  if (closeStart === -1 || closeStart <= openEnd) {
    throw new Error(`Malformed SVG: ${name}`);
  }
  const innerMarkup = svgText.slice(openEnd, closeStart);

  return { viewBox, innerMarkup };
}

// --- Layout slots (ported from app.js, with 4-icon bug fixed) ---

function getLayoutSlots(count) {
  if (count === 1) return [{ x: 0, y: 0, size: 24 }];
  if (count === 2)
    return [
      { x: 0, y: 0, size: 16 },
      { x: 8, y: 8, size: 16 },
    ];
  if (count === 3)
    return [
      { x: 0, y: 10, size: 14 },
      { x: 5, y: 0, size: 14 },
      { x: 10, y: 10, size: 14 },
    ];
  if (count === 4)
    return [
      { x: 0, y: 0, size: 14 },
      { x: 10, y: 0, size: 14 },
      { x: 0, y: 10, size: 14 },
      { x: 10, y: 10, size: 14 },
    ];
  return [
    { x: 5, y: 5, size: 14 },
    { x: 0, y: 10, size: 14 },
    { x: 0, y: 0, size: 14 },
    { x: 10, y: 0, size: 14 },
    { x: 10, y: 10, size: 14 },
  ];
}

// --- Composition ---

function buildCompositeSvg(sources) {
  const slots = getLayoutSlots(sources.length);
  const parts = [];

  for (let i = sources.length - 1; i >= 0; i--) {
    const slot = slots[i];
    const src = sources[i];
    parts.push(
      `<svg x="${slot.x}" y="${slot.y}" width="${slot.size}" height="${slot.size}" viewBox="${src.viewBox}" preserveAspectRatio="xMidYMid meet">${src.innerMarkup}</svg>`
    );
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_SIZE}" height="${CANVAS_SIZE}" viewBox="0 0 ${CANVAS_SIZE} ${CANVAS_SIZE}">`,
    ...parts,
    "</svg>",
  ].join("");
}

// --- Main ---

const { names, output, localOverrides } = parseArgs(process.argv);

console.log(`Fetching ${names.length} icon(s)...`);
const svgTexts = [];
for (const name of names) {
  svgTexts.push(await fetchIcon(name, localOverrides));
}

const sources = svgTexts.map((text, i) => parseSvg(text, names[i]));
const composite = buildCompositeSvg(sources);

const outDir = dirname(output);
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
writeFileSync(output, composite, "utf-8");
console.log(`Wrote ${basename(output)} → ${output}`);
