/** cardconjurer commit every downloaded file is pinned to. */
export const ccSha = '50961f62af7f3bb5a0f1980e241dfe8254962f35';
export const ccOrigin = `https://raw.githubusercontent.com/joshbirnholz/cardconjurer/${ccSha}/`;

/** Repository paths the app may download: images and fonts only, no traversal. */
const allowed = /^(img|fonts|data\/images)\/(?!.*\.\.)[A-Za-z0-9 _.\-/()&']+\.(png|svg|ttf|otf|woff2?)$/i;
export function isAllowedCcPath(path: string): boolean {
  return allowed.test(path) && !path.includes('//');
}

/** URL the renderer uses for a cardconjurer repository path, e.g. `img/frames/m15/regular/m15FrameW.png`. */
export function ccURL(path: string): string {
  return `proxy-asset://cardconjurer/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** CSS family name under which a cardconjurer font id (belerenb, mplantin, ...) is registered. */
export function ccFontFamily(id: string): string {
  return `cc-${id}`;
}
