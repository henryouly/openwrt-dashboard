import { UbusMode } from '../types/ubus';
import { MockUbusClient } from './mockUbusClient';
import { HttpUbusClient, UbusClient } from './ubusClient';

export function createUbusClient(mode: UbusMode, endpoint: string): UbusClient {
  if (mode === 'mock') {
    return new MockUbusClient();
  }
  return new HttpUbusClient(endpoint);
}

export function getDefaultConnectionSettings(): {
  mode: UbusMode;
  endpoint: string;
  pollIntervalMs: number;
} {
  const mode: UbusMode =
    import.meta.env.VITE_DEFAULT_MODE === 'live' ? 'live' : 'mock';
  const endpoint = import.meta.env.VITE_DEFAULT_UBUS_URL || '/ubus';
  const parsedPoll = Number(import.meta.env.VITE_POLL_INTERVAL_MS);
  const pollIntervalMs =
    Number.isFinite(parsedPoll) && parsedPoll >= 1000 ? parsedPoll : 3000;

  return { mode, endpoint, pollIntervalMs };
}

export type { UbusClient } from './ubusClient';
export { HttpUbusClient, parseProcStatCpu, UBUS_NULL_SESSION } from './ubusClient';
export { MockUbusClient } from './mockUbusClient';
