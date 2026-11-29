import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
let systemFonts: Promise<string[]> | undefined;

export async function listSystemFonts(): Promise<string[]> {
  if (!systemFonts) systemFonts = (async () => {
    const script = process.platform === 'darwin'
      ? ['-l', 'JavaScript', '-e', 'ObjC.import("AppKit"); ObjC.deepUnwrap($.NSFontManager.sharedFontManager.availableFontFamilies).join("\\n")']
      : process.platform === 'win32'
        ? ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', 'Add-Type -AssemblyName PresentationCore; [System.Windows.Media.Fonts]::SystemFontFamilies | ForEach-Object { $_.Source }']
        : ['--format=%{family}\\n'];
    const command = process.platform === 'darwin' ? '/usr/bin/osascript' : process.platform === 'win32' ? 'powershell.exe' : 'fc-list';
    const { stdout } = await execFileAsync(command, script, { timeout: 15_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true });
    return [...new Set(stdout.split(/[\r\n]+/).map(font => font.trim()).filter(font => font.length > 0 && font.length <= 256))]
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  })().catch(() => ['Arial', 'Arial Black', 'Calibri', 'Cambria', 'Georgia', 'Helvetica', 'Times New Roman', 'Verdana']);
  return systemFonts;
}
