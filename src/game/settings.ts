/** Player settings and best score, kept in the browser's local storage. */
export interface Settings {
  muted: boolean;
  reducedShake: boolean;
  reducedFlashes: boolean;
}

const SETTINGS_KEY = 'rockrollers.settings';
const BEST_KEY = 'rockrollers.best';
const DEFAULTS: Settings = { muted: false, reducedShake: false, reducedFlashes: false };

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage can be blocked; the game still works without it.
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(read(SETTINGS_KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  write(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadBest(): number {
  const best = Number(read(BEST_KEY));
  return Number.isFinite(best) && best > 0 ? Math.floor(best) : 0;
}

export function saveBest(score: number): void {
  write(BEST_KEY, String(score));
}
