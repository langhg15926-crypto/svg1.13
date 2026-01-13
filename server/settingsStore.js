import fs from 'node:fs/promises';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
const settingsPath = path.join(dataDir, 'settings.json');

const defaults = {
  apiBase: '',
  apiKey: '',
  extractModel: '',
  augmentModel: ''
};

export async function loadSettings() {
  try {
    const raw = await fs.readFile(settingsPath, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch {
    return { ...defaults };
  }
}

export async function saveSettings(settings) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
  return settings;
}

export function maskSettings(settings) {
  const safe = { ...settings };
  if (safe.apiKey) {
    safe.hasKey = true;
    safe.apiKeyHint = safe.apiKey.slice(-4);
    safe.apiKey = '';
  } else {
    safe.hasKey = false;
    safe.apiKeyHint = '';
  }
  return safe;
}
