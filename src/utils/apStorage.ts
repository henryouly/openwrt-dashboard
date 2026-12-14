import { ManagedApConfig } from '../types/ubus';

const AP_STORAGE_KEY = 'openwrt-dashboard-aps';

export function normalizeApUbusUrl(raw: string): string {
  let trimmed = raw.trim();
  if (!trimmed) return '';
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  trimmed = trimmed.replace(/\/+$/, '');
  if (!trimmed.endsWith('/ubus')) {
    trimmed = `${trimmed}/ubus`;
  }
  return trimmed;
}

export function loadSavedAps(): ManagedApConfig[] {
  try {
    const raw = window.localStorage.getItem(AP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ManagedApConfig =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            typeof item.name === 'string' &&
            typeof item.url === 'string' &&
            typeof item.username === 'string',
        ),
    );
  } catch {
    return [];
  }
}

export function saveAps(aps: ManagedApConfig[]): void {
  try {
    window.localStorage.setItem(AP_STORAGE_KEY, JSON.stringify(aps));
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}
