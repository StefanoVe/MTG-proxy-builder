const startsWith = (bytes: Uint8Array, signature: number[]) => signature.every((value, index) => bytes[index] === value);
const ascii = (text: string) => [...text].map(char => char.charCodeAt(0));

function looksLikeSvg(bytes: Uint8Array) {
  let text = new TextDecoder().decode(bytes.subarray(0, 4096)).replace(/^﻿/, '');
  for (;;) {
    text = text.trimStart();
    const skipped = /^<\?xml[\s\S]*?\?>|^<!--[\s\S]*?-->|^<!DOCTYPE[^>]*>/i.exec(text);
    if (!skipped) break;
    text = text.slice(skipped[0].length);
  }
  return /^<svg[\s>]/i.test(text);
}

export const ccContentTypes: Record<string, string> = {
  png: 'image/png', svg: 'image/svg+xml', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2'
};

export function ccContentType(path: string) {
  return ccContentTypes[path.split('.').pop()?.toLowerCase() ?? ''];
}

/**
 * The Kamigawa frames write their colors as `fill:%23rrggbb`, which an SVG reads as an invalid color and draws black.
 * Restores the hash in those color declarations; other files are returned unchanged.
 */
export function fixCcBytes(path: string, bytes: Uint8Array): Uint8Array {
  if (path.split('.').pop()?.toLowerCase() !== 'svg') return bytes;
  const text = new TextDecoder().decode(bytes).replace(/(fill|stroke|stop-color):%23([0-9a-fA-F]{3,8})/g, '$1:#$2');
  return new TextEncoder().encode(text);
}

/** True when the bytes match the signature of the file type given by the path extension. */
export function validateCcBytes(path: string, bytes: Uint8Array): boolean {
  switch (path.split('.').pop()?.toLowerCase()) {
    case 'png': return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'svg': return looksLikeSvg(bytes);
    case 'ttf': return startsWith(bytes, [0, 1, 0, 0]) || startsWith(bytes, ascii('true'));
    case 'otf': return startsWith(bytes, ascii('OTTO'));
    case 'woff': return startsWith(bytes, ascii('wOFF'));
    case 'woff2': return startsWith(bytes, ascii('wOF2'));
    default: return false;
  }
}
