// Extracts frame-pack geometry and asset paths from cardconjurer into src/shared/reconstruction/packs.json.
// Only numbers and repository paths are kept; images and fonts are downloaded at runtime.
// Packs not referenced by pack-table.ts, select.ts or layouts.ts, and version/frame fields the app never reads, are dropped.
// The keep-list is derived from those source files (and their tests) at extraction time.
import { readFile, writeFile } from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const sourceText = await readFile(new URL('src/shared/reconstruction/source.ts', root), 'utf8');
const sha = /ccSha = '([0-9a-f]{40})'/.exec(sourceText)?.[1];
if (!sha) throw new Error('ccSha not found in source.ts');
const raw = `https://raw.githubusercontent.com/joshbirnholz/cardconjurer/${sha}/`;
const headers = { 'User-Agent': 'frames-extract' };

async function get(url, attempt = 0) {
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return response;
  } catch (error) {
    if (attempt >= 2) throw error;
    return get(url, attempt + 1);
  }
}

const tree = (await (await get(`https://api.github.com/repos/joshbirnholz/cardconjurer/git/trees/${sha}?recursive=1`)).json());
if (tree.truncated) throw new Error('Repository tree truncated');
const paths = tree.tree.map(item => item.path);
const packPaths = paths.filter(path => /^js\/frames\/pack[^/]*\.js$/.test(path)).sort();

const round = value => typeof value === 'number' && !Number.isInteger(value) ? Math.round(value * 1e5) / 1e5 : value;
const clone = value => JSON.parse(JSON.stringify(value ?? null, (_, item) => typeof item === 'function' ? undefined : round(item)));
const strip = path => typeof path === 'string' ? path.replace(/^\/+/, '') : path;

const noop = () => { };
function loose() {
  const target = function () { };
  return new Proxy(target, {
    get: (_, key) => key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : key === 'text' ? '' : loose(),
    apply: () => loose(),
    set: () => true
  });
}
const anything = () => new Proxy({}, { get: (_, key) => key === 'then' ? undefined : noop, set: () => true });

async function evaluate(source) {
  const captured = { canvas: undefined, text: undefined, bottomInfo: undefined, scripts: [] };
  const elements = new Map();
  const element = selector => {
    if (!elements.has(selector)) {
      elements.set(selector, { onclick: null, disabled: false, value: '', checked: false, innerHTML: '', children: [], classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, click: noop, appendChild: noop, querySelector: () => element('child'), style: {} });
    }
    return elements.get(selector);
  };
  const card = { width: 2010, height: 2814, marginX: 0, marginY: 0, landscape: false, text: loose(), station: {}, png: undefined };
  const context = {
    console: { log: noop, warn: noop, error: noop },
    card,
    masks: [],
    document: { fonts: anything(), querySelector: element, querySelectorAll: () => [], createElement: () => element('created'), getElementById: element },
    previewContext: anything(),
    replacementMasks: undefined,
    getStandardWidth: () => 2010,
    getStandardHeight: () => 2814,
    scaleX: value => Math.round((value + card.marginX) * card.width),
    scaleY: value => Math.round((value + card.marginY) * card.height),
    scaleWidth: value => Math.round(value * card.width),
    scaleHeight: value => Math.round(value * card.height),
    resetCardIrregularities: async ({ canvas } = {}) => {
      captured.canvas = canvas ?? [2010, 2814, 0, 0];
      card.landscape = false;
      [card.width, card.height, card.marginX, card.marginY] = captured.canvas;
    },
    loadTextOptions: value => { captured.text = clone(value); card.text = value; },
    loadBottomInfo: async value => { captured.bottomInfo = clone(value); },
    loadScript: path => { captured.scripts.push(String(path).replace(/^.*\/(\w+)\.js$/, '$1')); return Promise.resolve(); },
    setTimeout: fn => { try { fn(); } catch { } return 0; },
    Math, JSON, Object, Array, Promise, Number, String, Boolean, parseInt, parseFloat, isNaN, Map, Set
  };
  vm.createContext(context);
  // Unknown globals resolve through the sandbox proxy-free path: predefine common helpers, then fall back below.
  for (const name of ['autoFitArt', 'resetSetSymbol', 'resetWatermark', 'loadFramePack', 'notify', 'drawFrames', 'bottomInfoEdited', 'watermarkEdited', 'loadMarginVersion', 'initializeStationFrame', 'drawTextBuffer', 'drawNewGuidelines', 'addTextbox', 'originalAddTextbox', 'originalTextEdited', 'setBottomInfoStyle', 'textEdited', 'LoadFABVersion', 'artEdited', 'drawCard']) {
    context[name] = (...args) => (name === 'notify' ? undefined : loose());
  }
  vm.runInContext(source, context, { timeout: 5000 });
  const button = element('#loadFrameVersion');
  let error;
  if (typeof button.onclick === 'function') {
    const run = async () => {
      let guard;
      const timeout = new Promise((_, reject) => { guard = setTimeout(() => reject(new Error('onclick timeout')), 5000); });
      try { await Promise.race([button.onclick(), timeout]); } finally { clearTimeout(guard); }
    };
    try { await run(); } catch (e) { error = e; }
  }
  return { context, captured, card, hasVersion: typeof button.onclick === 'function', error };
}

const packs = {};
const failures = [];
const queue = [...packPaths];
async function worker() {
  while (queue.length) {
    const path = queue.shift();
    const name = path.replace(/^js\/frames\/pack/, '').replace(/\.js$/, '');
    try {
      const source = await (await get(raw + path)).text();
      const { context, captured, card, hasVersion, error } = await evaluate(source);
      const frames = clone(context.availableFrames ?? []).map(frame => {
        const out = { name: frame.name, src: strip(frame.src) };
        if (Array.isArray(frame.masks) && frame.masks.length) out.masks = frame.masks.map(mask => ({ src: strip(mask.src), name: mask.name }));
        if (frame.bounds) out.bounds = frame.bounds;
        if (frame.ogBounds) out.ogBounds = frame.ogBounds;
        if (frame.noDefaultMask) out.noDefaultMask = true;
        return out;
      });
      const data = { frames };
      if (hasVersion && !error && captured.canvas) {
        const version = { name: card.version, canvas: [captured.canvas[0], captured.canvas[1]], landscape: !!card.landscape };
        if (card.artBounds) version.art = clone(card.artBounds);
        if (card.setSymbolBounds) version.setSymbol = clone(card.setSymbolBounds);
        if (card.watermarkBounds) version.watermark = clone(card.watermarkBounds);
        if (captured.text) version.text = captured.text;
        const masks = clone(context.replacementMasks);
        if (masks && Object.keys(masks).length) version.replacementMasks = Object.fromEntries(Object.entries(masks).map(([key, value]) => [key, strip(typeof value === 'object' && value ? value.src : value)]));
        if (captured.bottomInfo) { version.bottomInfo = 'custom'; version.bottomInfoOptions = captured.bottomInfo; }
        if (captured.scripts.length) version.scripts = [...new Set(captured.scripts)];
        data.version = version;
      } else if (error && !/is not defined/.test(error.message)) {
        failures.push(`${name}: onclick ${error ? `failed: ${error.message}` : 'did not reset the card'}`);
      }
      packs[name] = data;
    } catch (e) {
      failures.push(`${name}: ${e.message}`);
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

// Keep only packs the app references, and only the version/frame fields it reads.
const keepText = [];
for (const file of ['src/shared/reconstruction/pack-table.ts', 'src/shared/reconstruction/select.ts', 'src/shared/reconstruction/layouts.ts', 'tests/reconstruction.test.ts', 'tests/layouts.test.ts']) {
  try { keepText.push(await readFile(new URL(file, root), 'utf8')); } catch { }
}
const keepSource = keepText.join('\n');
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const packCount = Object.keys(packs).length;
for (const name of Object.keys(packs)) {
  if (!new RegExp("['\"`]" + escapeRegExp(name) + "['\"`]").test(keepSource)) delete packs[name];
}
console.log(`pruned packs: kept ${Object.keys(packs).length} of ${packCount}`);
const versionKeys = new Set(['x', 'y', 'width', 'height', 'size', 'font', 'color', 'align', 'oneLine', 'vertical', 'noVerticalCenter', 'shadowX', 'shadowY', 'shadow', 'manaCost', 'manaSpacing', 'manaPlacement', 'manaPrefix', 'outlineWidth', 'outlineColor', 'rotation']);
for (const pack of Object.values(packs)) {
  const version = pack.version;
  if (version) {
    for (const key of ['name', 'watermark', 'bottomInfo', 'bottomInfoOptions', 'scripts']) delete version[key];
    for (const option of Object.values(version.text ?? {})) {
      if (option && typeof option === 'object') for (const key of Object.keys(option)) if (!versionKeys.has(key)) delete option[key];
    }
  }
  for (const frame of pack.frames) {
    delete frame.ogBounds;
    delete frame.noDefaultMask;
  }
}

// Font ids -> repository paths from the @font-face rules of the stylesheet.
const css = await (await get(raw + 'css/style-9.css')).text();
const fonts = {};
for (const rule of css.matchAll(/@font-face\s*{([^}]*)}/g)) {
  const family = /font-family:\s*['"]?([^;'"]+)['"]?\s*;/.exec(rule[1])?.[1].trim();
  const url = /url\(\s*['"]?([^'")]+)['"]?\s*\)/.exec(rule[1])?.[1];
  if (family && url) fonts[family] = url.replace(/^(\.\.\/|\/)+/, '').replace(/^data\//, '');
}
const treeSet = new Set(paths);
for (const [id, path] of Object.entries(fonts)) {
  if (!treeSet.has(path) && treeSet.has(path + '.otf')) fonts[id] = path + '.otf';
  else if (!treeSet.has(path)) failures.push(`font ${id}: ${path} not in repository tree`);
}

const files = new Set();
for (const pack of Object.values(packs)) {
  for (const frame of pack.frames) {
    files.add(frame.src);
    for (const mask of frame.masks ?? []) files.add(mask.src);
  }
  for (const mask of Object.values(pack.version?.replacementMasks ?? {})) files.add(mask);
}
const sortedPacks = Object.fromEntries(Object.entries(packs).sort(([a], [b]) => a.localeCompare(b)));
const allFiles = [...files].filter(Boolean).sort();
const missing = allFiles.filter(file => !treeSet.has(file));
const catalog = { sha, packs: sortedPacks, fonts, files: allFiles.filter(file => treeSet.has(file)) };
const json = JSON.stringify(catalog);
await writeFile(new URL('src/shared/reconstruction/packs.json', root), json + '\n');
await writeFile(new URL('src/shared/reconstruction/SOURCE.txt', root), `Upstream: https://github.com/joshbirnholz/cardconjurer
Commit: ${sha}
Extracted: ${new Date().toISOString().slice(0, 10)} by scripts/extract-cardconjurer.mjs (npm run frames:extract)
Only numeric geometry and repository paths are vendored in packs.json.
The upstream repository has no license: images and fonts are never committed and are downloaded at runtime from the pinned commit.
`);
console.log(`packs: ${Object.keys(packs).length}/${packPaths.length}, versions: ${Object.values(packs).filter(p => p.version).length}, fonts: ${Object.keys(fonts).length}, files: ${catalog.files.length}, size: ${(json.length / 1024).toFixed(0)} KB`);
if (missing.length) failures.push(`${missing.length} referenced files missing upstream (dropped from files): ${missing.slice(0, 5).join(', ')}...`);
const bad = failures.filter(Boolean);
if (bad.length) console.log(`problems (${bad.length}):\n` + bad.join('\n'));
