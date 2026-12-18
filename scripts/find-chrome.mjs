import { existsSync, readdirSync } from 'node:fs';

// Finds a Chromium or Chrome that is already installed, so the check never downloads a browser.
// Order: $CHROME_PATH, Playwright's preinstalled Chromium, then system Chrome or Chromium.
export function findChrome() {
  const candidates = [process.env.CHROME_PATH, '/opt/pw-browsers/chromium'];
  if (existsSync('/opt/pw-browsers')) {
    for (const d of readdirSync('/opt/pw-browsers').filter((x) => x.startsWith('chromium-')).sort().reverse()) {
      candidates.push(`/opt/pw-browsers/${d}/chrome-linux64/chrome`, `/opt/pw-browsers/${d}/chrome-linux/chrome`);
    }
  }
  candidates.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error('No Chrome or Chromium found. Install Chrome, or set CHROME_PATH to its executable.');
  return found;
}
