const repository = 'StefanoVe/mtg-proxy-builder';
const latestReleaseEndpoint = `https://api.github.com/repos/${repository}/releases/latest`;
export const releasesURL = `https://github.com/${repository}/releases`;

// Published GitHub tags include the workflow run number after the app version.
const releaseVersionPattern = /^v?(\d+\.\d+\.\d+)(?:-build\.\d+)?$/;

export type UpdateAsset = { url: string; size: number };

async function latestRelease() {
  const response = await fetch(latestReleaseEndpoint, {
    headers: { Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) return null;
  const release = await response.json();
  if (release?.draft || release?.prerelease || typeof release?.tag_name !== 'string') return null;
  return release;
}

export async function findUpdateAsset(suffix: string): Promise<UpdateAsset | null> {
  try {
    const assets = (await latestRelease())?.assets;
    if (!Array.isArray(assets)) return null;
    const asset = assets.find(item => typeof item?.name === 'string' && item.name.endsWith(suffix));
    // GitHub may return the repository name with different letter case than the one configured here.
    const prefix = `https://github.com/${repository}/releases/download/`.toLowerCase();
    if (typeof asset?.browser_download_url !== 'string' || !asset.browser_download_url.toLowerCase().startsWith(prefix)) return null;
    if (!Number.isSafeInteger(asset.size) || asset.size <= 0) return null;
    return { url: asset.browser_download_url, size: asset.size };
  } catch {
    return null;
  }
}

export async function checkForUpdate(installedVersion: string): Promise<string | null> {
  try {
    const release = await latestRelease();
    if (!release) return null;
    const published = releaseVersionPattern.exec(release.tag_name)?.[1];
    const installed = releaseVersionPattern.exec(installedVersion)?.[1];
    if (!published || !installed) return null;

    const current = installed.split('.').map(Number);
    for (const [index, part] of published.split('.').map(Number).entries()) {
      if (part !== current[index]) return part > current[index] ? published : null;
    }
  } catch {
    // A failed update check should never interrupt opening the editor.
  }
  return null;
}
