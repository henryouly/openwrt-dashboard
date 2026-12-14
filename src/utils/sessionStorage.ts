import { UbusMode } from '../types/ubus';

const GATEWAY_SESSION_KEY = 'openwrt-dashboard-gw-session';
const AP_SESSIONS_KEY = 'openwrt-dashboard-ap-sessions';

export interface SavedGatewaySession {
  mode: UbusMode;
  endpoint: string;
  username: string;
  sessionId: string;
}

export function loadGatewaySession(): SavedGatewaySession | null {
  try {
    const raw = window.sessionStorage.getItem(GATEWAY_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      (parsed.mode === 'live' || parsed.mode === 'mock') &&
      typeof parsed.endpoint === 'string' &&
      typeof parsed.username === 'string' &&
      typeof parsed.sessionId === 'string' &&
      parsed.sessionId.length > 0
    ) {
      return parsed as SavedGatewaySession;
    }
  } catch {
    // Ignore storage errors.
  }
  return null;
}

export function saveGatewaySession(session: SavedGatewaySession): void {
  try {
    window.sessionStorage.setItem(GATEWAY_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors.
  }
}

export function clearGatewaySession(): void {
  try {
    window.sessionStorage.removeItem(GATEWAY_SESSION_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function loadApSessions(): Record<string, string> {
  try {
    const raw = window.sessionStorage.getItem(AP_SESSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    // Ignore storage errors.
  }
  return {};
}

export function saveApSession(apId: string, sessionId: string): void {
  try {
    const map = loadApSessions();
    map[apId] = sessionId;
    window.sessionStorage.setItem(AP_SESSIONS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors.
  }
}

export function removeApSession(apId: string): void {
  try {
    const map = loadApSessions();
    delete map[apId];
    window.sessionStorage.setItem(AP_SESSIONS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors.
  }
}

export function clearApSessions(): void {
  try {
    window.sessionStorage.removeItem(AP_SESSIONS_KEY);
  } catch {
    // Ignore storage errors.
  }
}
