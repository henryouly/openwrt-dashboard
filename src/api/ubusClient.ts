import {
  ActivityEvent,
  DhcpLeasesResponse,
  HostHintsMap,
  NetworkDeviceStatusMap,
  NetworkInterfaceStatus,
  ProcStatCpuSnapshot,
  SystemBoardInfo,
  SystemInfo,
  UbusError,
  UbusMode,
  UbusRpcRequest,
  UbusRpcResponse,
  UbusSession,
  WifiInterfaceSnapshot,
  WifiRadioInfo,
  WifiStationEntry,
} from '../types/ubus';

export const UBUS_NULL_SESSION = '00000000000000000000000000000000';

const UBUS_STATUS_MESSAGES: Record<number, string> = {
  0: 'OK',
  1: 'Invalid command',
  2: 'Invalid argument',
  3: 'Method not found',
  4: 'Object not found',
  5: 'No data',
  6: 'Permission denied',
  7: 'Request timed out',
  8: 'Not supported',
  9: 'Unknown ubus error',
  10: 'Connection failed',
};

export interface UbusClient {
  readonly mode: UbusMode;
  readonly endpoint: string;
  login(username: string, password: string): Promise<UbusSession>;
  logout(): Promise<void>;
  isAuthenticated(): boolean;
  getSystemBoard(): Promise<SystemBoardInfo>;
  getSystemInfo(): Promise<SystemInfo>;
  readCpuStat(): Promise<ProcStatCpuSnapshot | null>;
  getInterfaces(): Promise<NetworkInterfaceStatus[]>;
  getNetworkDevices(): Promise<NetworkDeviceStatusMap>;
  getDhcpLeases(): Promise<DhcpLeasesResponse>;
  getHostHints(): Promise<HostHintsMap>;
  getWifiSnapshots(): Promise<WifiInterfaceSnapshot[]>;
  getRecentEvents(): Promise<ActivityEvent[]>;
  reboot(): Promise<void>;
}

/**
 * Parse the aggregate `cpu` line from Linux `/proc/stat`.
 * Fields: user nice system idle iowait irq softirq steal ...
 */
export function parseProcStatCpu(content: string): ProcStatCpuSnapshot | null {
  const cpuLine = content
    .split('\n')
    .find((line) => line.startsWith('cpu '));

  if (!cpuLine) {
    return null;
  }

  const values = cpuLine
    .trim()
    .split(/\s+/)
    .slice(1)
    .map((part) => Number(part));

  if (values.length < 4 || values.some((value) => !Number.isFinite(value))) {
    return null;
  }

  const idle = (values[3] ?? 0) + (values[4] ?? 0);
  const total = values.reduce((sum, value) => sum + value, 0);

  if (total <= 0) {
    return null;
  }

  return { idle, total };
}

function classifyLogLine(line: string, index: number): ActivityEvent {
  const lower = line.toLowerCase();
  let severity: ActivityEvent['severity'] = 'info';
  let category: ActivityEvent['category'] = 'system';

  if (lower.includes('hostapd') || lower.includes('wlan') || lower.includes('sta ')) {
    category = 'wifi';
  } else if (lower.includes('dropbear') || lower.includes('login') || lower.includes('auth')) {
    category = 'auth';
  } else if (lower.includes('dhcp') || lower.includes('netifd') || lower.includes('wan')) {
    category = 'network';
  }

  if (lower.includes('error') || lower.includes('fail') || lower.includes('denied')) {
    severity = 'bad';
  } else if (lower.includes('warn') || lower.includes('wrong') || lower.includes('deauth')) {
    severity = 'warn';
  } else if (lower.includes('authenticated') || lower.includes('associated') || lower.includes('up')) {
    severity = 'ok';
  }

  return {
    id: `log-${index}-${line.slice(0, 24)}`,
    timestamp: Date.now() - index * 30_000,
    severity,
    category,
    message: line.trim(),
  };
}

export class HttpUbusClient implements UbusClient {
  readonly mode: UbusMode = 'live';
  readonly endpoint: string;

  private readonly extraHeaders: Record<string, string>;
  private sessionId: string | null = null;
  private requestId = 1;

  constructor(endpoint: string, extraHeaders: Record<string, string> = {}) {
    this.endpoint = endpoint.trim() || '/ubus';
    this.extraHeaders = extraHeaders;
  }

  isAuthenticated(): boolean {
    return this.sessionId !== null;
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  restoreSession(sessionId: string): void {
    this.sessionId = sessionId;
  }

  async login(username: string, password: string): Promise<UbusSession> {
    const session = await this.call<UbusSession>(
      'session',
      'login',
      { username, password },
      UBUS_NULL_SESSION,
    );

    if (!session?.ubus_rpc_session) {
      throw new UbusError('Invalid login response from OpenWRT ubus.', {
        isAuthError: true,
      });
    }

    this.sessionId = session.ubus_rpc_session;
    return session;
  }

  async logout(): Promise<void> {
    if (!this.sessionId) {
      return;
    }

    const activeSid = this.sessionId;
    this.sessionId = null;

    try {
      await this.call('session', 'destroy', {}, activeSid);
    } catch {
      // Session may already be expired; local logout still succeeds.
    }
  }

  async getSystemBoard(): Promise<SystemBoardInfo> {
    return this.call<SystemBoardInfo>('system', 'board', {});
  }

  async getSystemInfo(): Promise<SystemInfo> {
    return this.call<SystemInfo>('system', 'info', {});
  }

  async readCpuStat(): Promise<ProcStatCpuSnapshot | null> {
    try {
      const response = await this.call<{ data?: string }>(
        'file',
        'read',
        { path: '/proc/stat' },
        undefined,
        true,
      );
      if (!response?.data) {
        return null;
      }
      return parseProcStatCpu(response.data);
    } catch {
      return null;
    }
  }

  async getInterfaces(): Promise<NetworkInterfaceStatus[]> {
    try {
      const res = await this.call<{ interface?: NetworkInterfaceStatus[] }>(
        'network.interface',
        'dump',
        {},
        undefined,
        true,
      );
      return Array.isArray(res?.interface) ? res.interface : [];
    } catch {
      return [];
    }
  }

  async getNetworkDevices(): Promise<NetworkDeviceStatusMap> {
    try {
      const res = await this.call<NetworkDeviceStatusMap>(
        'network.device',
        'status',
        {},
        undefined,
        true,
      );
      return res ?? {};
    } catch {
      return {};
    }
  }

  async getDhcpLeases(): Promise<DhcpLeasesResponse> {
    try {
      const res = await this.call<DhcpLeasesResponse>(
        'luci-rpc',
        'getDHCPLeases',
        {},
        undefined,
        true,
      );
      return res ?? { dhcp_leases: [] };
    } catch {
      return { dhcp_leases: [] };
    }
  }

  async getHostHints(): Promise<HostHintsMap> {
    try {
      const res = await this.call<HostHintsMap>(
        'luci-rpc',
        'getHostHints',
        {},
        undefined,
        true,
      );
      return res ?? {};
    } catch {
      return {};
    }
  }

  async getWifiSnapshots(): Promise<WifiInterfaceSnapshot[]> {
    interface WirelessStatusRadio {
      up?: boolean;
      config?: { band?: string; channel?: string | number };
      interfaces?: Array<{
        ifname?: string;
        config?: { mode?: string; ssid?: string; encryption?: string };
        iwinfo?: WifiRadioInfo;
      }>;
    }

    const deviceMeta = new Map<
      string,
      {
        ssid?: string;
        channel?: number;
        frequency?: number;
        encryption?: string;
        embeddedInfo?: WifiRadioInfo;
      }
    >();

    const ingestRadioMap = (map: Record<string, WirelessStatusRadio> | null) => {
      if (!map || typeof map !== 'object') return;
      for (const radio of Object.values(map)) {
        const band = radio?.config?.band;
        const rawChan = Number(radio?.config?.channel);
        const channel =
          Number.isFinite(rawChan) && rawChan > 0 ? rawChan : undefined;
        const fallbackFreq =
          band === '6g'
            ? 6000
            : band === '5g'
              ? 5180
              : band === '2g'
                ? 2437
                : undefined;

        for (const iface of radio?.interfaces ?? []) {
          if (!iface?.ifname) continue;
          const prev = deviceMeta.get(iface.ifname);
          deviceMeta.set(iface.ifname, {
            ssid: iface.config?.ssid ?? prev?.ssid,
            channel: channel ?? prev?.channel,
            frequency: fallbackFreq ?? prev?.frequency,
            encryption: iface.config?.encryption ?? prev?.encryption,
            embeddedInfo: iface.iwinfo ?? prev?.embeddedInfo,
          });
        }
      }
    };

    // 1. Discover wireless interfaces via `luci-rpc.getWirelessDevices` first (allowed by stock LuCI ACLs).
    const luciWifiRes = await this.call<Record<string, WirelessStatusRadio>>(
      'luci-rpc',
      'getWirelessDevices',
      {},
      undefined,
      true,
    ).catch(() => null);
    ingestRadioMap(luciWifiRes);

    // Fallback to `iwinfo.devices` / `network.wireless.status` only if `luci-rpc` returned nothing.
    if (deviceMeta.size === 0) {
      const [iwRes, netWifiRes] = await Promise.all([
        this.call<{ devices?: string[] }>(
          'iwinfo',
          'devices',
          {},
          undefined,
          true,
        ).catch(() => null),
        this.call<Record<string, WirelessStatusRadio>>(
          'network.wireless',
          'status',
          {},
          undefined,
          true,
        ).catch(() => null),
      ]);

      if (Array.isArray(iwRes?.devices)) {
        for (const dev of iwRes.devices) {
          if (dev) deviceMeta.set(dev, {});
        }
      }
      ingestRadioMap(netWifiRes);
    }

    const devices = Array.from(deviceMeta.keys());
    if (devices.length === 0) {
      return [];
    }

    // 2. For each interface, fetch `iwinfo.assoclist` (allowed by stock LuCI ACLs),
    //    falling back to `hostapd.<ifname>.get_clients` only if `iwinfo.assoclist` fails.
    const snapshots = await Promise.all(
      devices.map(async (device): Promise<WifiInterfaceSnapshot | null> => {
        const meta = deviceMeta.get(device) ?? {};
        const [iwInfo, iwAssoc] = await Promise.all([
          meta.embeddedInfo
            ? Promise.resolve(meta.embeddedInfo)
            : this.call<WifiRadioInfo>(
                'iwinfo',
                'info',
                { device },
                undefined,
                true,
              ).catch(() => null),
          this.call<{ results?: WifiStationEntry[] }>(
            'iwinfo',
            'assoclist',
            { device },
            undefined,
            true,
          ).catch(() => null),
        ]);

        const hostapdClients =
          iwAssoc === null
            ? await this.call<{
                freq?: number;
                clients?: Record<
                  string,
                  {
                    auth?: boolean;
                    assoc?: boolean;
                    authorized?: boolean;
                    signal?: number;
                  }
                >;
              }>(`hostapd.${device}`, 'get_clients', {}, undefined, true).catch(
                () => null,
              )
            : null;

        if (!iwInfo && !hostapdClients && !meta.ssid) {
          return null;
        }

        const stationsByMac = new Map<string, WifiStationEntry>();

        for (const st of iwAssoc?.results ?? []) {
          if (!st?.mac) continue;
          stationsByMac.set(st.mac.toUpperCase(), {
            ...st,
            mac: st.mac.toUpperCase(),
          });
        }

        if (hostapdClients?.clients) {
          for (const [rawMac, st] of Object.entries(hostapdClients.clients)) {
            if (st?.assoc === false && st?.authorized === false) continue;
            const mac = rawMac.toUpperCase();
            const existing = stationsByMac.get(mac);
            if (existing) {
              if (existing.signal == null && typeof st?.signal === 'number') {
                existing.signal = st.signal;
              }
            } else {
              stationsByMac.set(mac, {
                mac,
                signal: typeof st?.signal === 'number' ? st.signal : undefined,
              });
            }
          }
        }

        const info: WifiRadioInfo = {
          device,
          ssid: iwInfo?.ssid ?? meta.ssid,
          bssid: iwInfo?.bssid,
          mode: iwInfo?.mode ?? 'Master',
          channel: iwInfo?.channel ?? meta.channel,
          frequency: iwInfo?.frequency ?? hostapdClients?.freq ?? meta.frequency,
          txpower: iwInfo?.txpower,
          noise: iwInfo?.noise,
          bitrate: iwInfo?.bitrate,
          encryption:
            iwInfo?.encryption ??
            (meta.encryption
              ? {
                  enabled: meta.encryption !== 'none',
                  description: meta.encryption,
                }
              : undefined),
        };

        return {
          device,
          info,
          stations: Array.from(stationsByMac.values()),
        };
      }),
    );

    return snapshots.filter(
      (item): item is WifiInterfaceSnapshot => item !== null,
    );
  }

  async getRecentEvents(): Promise<ActivityEvent[]> {
    try {
      const res = await this.call<{ stdout?: string }>(
        'file',
        'exec',
        {
          command: '/sbin/logread',
          params: ['-l', '25'],
        },
        undefined,
        true,
      );
      if (!res?.stdout) {
        return [];
      }
      return res.stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .reverse()
        .slice(0, 25)
        .map((line, index) => classifyLogLine(line, index));
    } catch {
      return [];
    }
  }

  async reboot(): Promise<void> {
    await this.call('system', 'reboot', {});
  }

  async call<T = unknown>(
    object: string,
    method: string,
    params: Record<string, unknown> = {},
    sessionOverride?: string,
    optional = false,
  ): Promise<T> {
    const sid = sessionOverride ?? this.sessionId;
    if (!sid) {
      throw new UbusError('Not authenticated. Please sign in to the router.', {
        isAuthError: true,
      });
    }

    const payload: UbusRpcRequest = {
      jsonrpc: '2.0',
      id: this.requestId++,
      method: 'call',
      params: [sid, object, method, params],
    };

    let response: Response;
    try {
      response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...this.extraHeaders,
        },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Network error';
      throw new UbusError(
        `Could not reach ${this.endpoint} (${detail}). Check router URL, CORS, or Vite proxy.`,
      );
    }

    if (!response.ok) {
      throw new UbusError(
        `OpenWRT ubus HTTP ${response.status} (${response.statusText || 'request failed'})`,
        {
          httpStatus: response.status,
          isAuthError: response.status === 401 || response.status === 403,
        },
      );
    }

    let data: UbusRpcResponse<T>;
    try {
      data = (await response.json()) as UbusRpcResponse<T>;
    } catch {
      throw new UbusError('Router returned non-JSON response from /ubus.');
    }

    if (data.error) {
      const isAuthError = data.error.code === -32002;
      if (isAuthError && !sessionOverride && !optional) {
        this.sessionId = null;
      }
      throw new UbusError(
        data.error.message || `ubus JSON-RPC error ${data.error.code}`,
        {
          ubusCode: data.error.code,
          isAuthError,
        },
      );
    }

    if (!Array.isArray(data.result) || (data.result as unknown[]).length === 0) {
      throw new UbusError('Malformed ubus RPC response.');
    }

    const [statusCode, resultBody] = data.result;
    if (statusCode !== 0) {
      const statusLabel =
        UBUS_STATUS_MESSAGES[statusCode] ?? `ubus error code ${statusCode}`;
      const isAuthError = statusCode === 6;
      if (isAuthError && object === 'session' && method === 'login') {
        throw new UbusError('Invalid username or password.', {
          ubusCode: statusCode,
          isAuthError: true,
        });
      }
      throw new UbusError(`${object}.${method} failed: ${statusLabel}`, {
        ubusCode: statusCode,
        isAuthError,
      });
    }

    return resultBody as T;
  }
}
