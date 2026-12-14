import { batch, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import {
  createApUbusClient,
  createUbusClient,
  getDefaultConnectionSettings,
  HttpUbusClient,
  UbusClient,
} from '../api';
import { createMockSecondaryAp } from '../api/mockUbusClient';
import {
  ActivityEvent,
  ClientDevice,
  DhcpLeasesResponse,
  HostHintsMap,
  ManagedApConfig,
  ManagedApRuntime,
  NetworkDeviceStatusMap,
  NetworkInterfaceStatus,
  ProcStatCpuSnapshot,
  SystemBoardInfo,
  SystemInfo,
  TelemetrySample,
  UbusError,
  UbusMode,
  WifiInterfaceSnapshot,
} from '../types/ubus';
import { loadSavedAps, normalizeApUbusUrl, saveAps } from '../utils/apStorage';
import { decodeUbusLoad, frequencyToBand } from '../utils/format';
import {
  clearApSessions,
  clearGatewaySession,
  loadApSessions,
  loadGatewaySession,
  removeApSession,
  saveApSession,
  saveGatewaySession,
} from '../utils/sessionStorage';

const MAX_HISTORY_SAMPLES = 36;

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'rebooting';

export interface ConnectParams {
  mode: UbusMode;
  endpoint: string;
  username: string;
  password: string;
}

export interface AddApParams {
  name: string;
  url: string;
  username: string;
  password: string;
  useDevProxy: boolean;
}

export interface WanSummary {
  online: boolean;
  name: string;
  device: string | null;
  ip: string | null;
  gateway: string | null;
  proto: string | null;
  uptime: number | null;
  dnsServers: string[];
}

export interface UseRouterDataResult {
  mode: UbusMode;
  endpoint: string;
  username: string;
  connectionState: ConnectionState;
  board: SystemBoardInfo | null;
  info: SystemInfo | null;
  interfaces: NetworkInterfaceStatus[];
  devices: NetworkDeviceStatusMap;
  gatewayWifi: WifiInterfaceSnapshot[];
  wifi: WifiInterfaceSnapshot[];
  aps: ManagedApRuntime[];
  clients: ClientDevice[];
  events: ActivityEvent[];
  wan: WanSummary;
  cpuPercent: number | null;
  cpuStatSupported: boolean;
  latestRxBytesPerSec: number;
  latestTxBytesPerSec: number;
  history: TelemetrySample[];
  pollIntervalMs: number;
  isPollingPaused: boolean;
  lastUpdatedAt: number | null;
  error: string | null;
  statusMessage: string | null;
  setPollIntervalMs: (ms: number) => void;
  togglePollingPaused: () => void;
  connect: (params: ConnectParams) => Promise<void>;
  disconnect: () => Promise<void>;
  refreshNow: () => Promise<void>;
  triggerReboot: () => Promise<void>;
  addAp: (params: AddApParams) => Promise<void>;
  connectAp: (apId: string, password: string) => Promise<void>;
  disconnectAp: (apId: string) => Promise<void>;
  removeAp: (apId: string) => Promise<void>;
  rebootAp: (apId: string) => Promise<void>;
}

function computeMemoryUsedPercent(info: SystemInfo): number {
  const { total, available, free, buffered, cached } = info.memory;
  if (total <= 0) return 0;
  const effectiveAvailable =
    available > 0 ? available : free + buffered + cached;
  const used = Math.max(0, total - effectiveAvailable);
  return Math.min(100, Math.max(0, (used / total) * 100));
}

function resolveWanSummary(interfaces: NetworkInterfaceStatus[]): WanSummary {
  const wan =
    interfaces.find(
      (iface) =>
        iface.up &&
        iface.route?.some((r) => r.target === '0.0.0.0' && r.mask === 0),
    ) ??
    interfaces.find((iface) => iface.interface === 'wan') ??
    interfaces.find((iface) => iface.interface === 'wan6');

  if (!wan) {
    return {
      online: false,
      name: 'WAN',
      device: null,
      ip: null,
      gateway: null,
      proto: null,
      uptime: null,
      dnsServers: [],
    };
  }

  const defaultRoute = wan.route?.find(
    (r) => r.target === '0.0.0.0' && r.mask === 0,
  );
  const ip = wan['ipv4-address']?.[0]?.address ?? null;

  return {
    online: Boolean(wan.up && (ip || defaultRoute?.nexthop)),
    name: wan.interface.toUpperCase(),
    device: wan.l3_device ?? wan.device ?? null,
    ip,
    gateway: defaultRoute?.nexthop ?? null,
    proto: wan.proto ?? null,
    uptime: wan.uptime ?? null,
    dnsServers: wan['dns-server'] ?? [],
  };
}

function buildClientsList(
  leases: DhcpLeasesResponse,
  hints: HostHintsMap,
  allWifi: WifiInterfaceSnapshot[],
  devices: NetworkDeviceStatusMap,
): ClientDevice[] {
  const byMac = new Map<string, ClientDevice>();
  const routerMacs = new Set<string>();
  for (const dev of Object.values(devices)) {
    if (dev.macaddr) routerMacs.add(dev.macaddr.toUpperCase());
  }

  // 1. Seed from wireless stations across the gateway AND all online secondary APs
  for (const radio of allWifi) {
    const band = frequencyToBand(radio.info.frequency);
    const ssid = radio.info.ssid || radio.device;
    for (const sta of radio.stations) {
      const mac = sta.mac.toUpperCase();
      if (routerMacs.has(mac)) continue;
      const existing = byMac.get(mac);
      // If a station briefly appears on two APs during roaming, prefer the stronger signal
      if (
        existing &&
        existing.signalDbm != null &&
        sta.signal != null &&
        existing.signalDbm > sta.signal
      ) {
        continue;
      }
      byMac.set(mac, {
        mac,
        name: existing?.name ?? mac,
        ip: existing?.ip ?? '—',
        connection: 'wifi',
        ssid,
        band,
        apId: radio.apId,
        apName: radio.apName,
        signalDbm: sta.signal,
        rxRateMbps: sta.rx?.rate ? Math.round(sta.rx.rate / 1000) : undefined,
        txRateMbps: sta.tx?.rate ? Math.round(sta.tx.rate / 1000) : undefined,
        online: true,
      });
    }
  }

  // 2. Merge DHCP leases
  for (const lease of leases.dhcp_leases ?? []) {
    const mac = lease.macaddr.toUpperCase();
    if (routerMacs.has(mac)) continue;
    const existing = byMac.get(mac);
    const hostname =
      lease.hostname && lease.hostname !== '*' ? lease.hostname : undefined;
    if (existing) {
      existing.ip = lease.ipaddr || existing.ip;
      if (hostname) existing.name = hostname;
      existing.leaseExpires = lease.expires;
    } else {
      byMac.set(mac, {
        mac,
        name: hostname || lease.ipaddr || mac,
        ip: lease.ipaddr || '—',
        connection: 'wired',
        leaseExpires: lease.expires,
        online: true,
      });
    }
  }

  // 3. Enrich with host hints
  for (const [rawMac, hint] of Object.entries(hints)) {
    const mac = rawMac.toUpperCase();
    if (routerMacs.has(mac)) continue;
    const existing = byMac.get(mac);
    const ip = hint.ipaddrs?.[0];
    const ipv6 = hint.ip6addrs?.[0];
    if (existing) {
      if (
        hint.name &&
        (existing.name === existing.mac || existing.name === existing.ip)
      ) {
        existing.name = hint.name;
      }
      if (ip && existing.ip === '—') existing.ip = ip;
      if (ipv6) existing.ipv6 = ipv6;
    } else if (ip || hint.name) {
      byMac.set(mac, {
        mac,
        name: hint.name || ip || mac,
        ip: ip || '—',
        ipv6,
        connection: 'wired',
        online: true,
      });
    }
  }

  return Array.from(byMac.values()).sort((a, b) => {
    if (a.connection !== b.connection) {
      return a.connection === 'wifi' ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

function initialLiveAps(): ManagedApRuntime[] {
  return loadSavedAps().map((config) => ({
    config,
    status: 'disconnected',
    error: null,
    board: null,
    info: null,
    wifi: [],
    lastUpdatedAt: null,
  }));
}

export function useRouterData(): UseRouterDataResult {
  const defaults = getDefaultConnectionSettings();

  let client: UbusClient | null = null;
  const apClients = new Map<string, HttpUbusClient>();
  let prevCpuSnapshot: ProcStatCpuSnapshot | null = null;
  let prevWanCounters: {
    rx: number;
    tx: number;
    at: number;
  } | null = null;
  let rebooting = false;

  const [mode, setMode] = createSignal<UbusMode>(defaults.mode);
  const [endpoint, setEndpoint] = createSignal<string>(defaults.endpoint);
  const [username, setUsername] = createSignal<string>('root');
  const [connectionState, setConnectionState] =
    createSignal<ConnectionState>('disconnected');

  const [board, setBoard] = createSignal<SystemBoardInfo | null>(null);
  const [info, setInfo] = createSignal<SystemInfo | null>(null);
  const [interfaces, setInterfaces] = createSignal<NetworkInterfaceStatus[]>([]);
  const [devices, setDevices] = createSignal<NetworkDeviceStatusMap>({});
  const [leases, setLeases] = createSignal<DhcpLeasesResponse>({ dhcp_leases: [] });
  const [hints, setHints] = createSignal<HostHintsMap>({});
  const [gatewayWifi, setGatewayWifi] = createSignal<WifiInterfaceSnapshot[]>([]);
  const [aps, setAps] = createSignal<ManagedApRuntime[]>(
    defaults.mode === 'mock' ? [createMockSecondaryAp()] : initialLiveAps(),
  );
  const [events, setEvents] = createSignal<ActivityEvent[]>([]);

  const [cpuPercent, setCpuPercent] = createSignal<number | null>(null);
  const [cpuStatSupported, setCpuStatSupported] = createSignal<boolean>(true);
  const [latestRxBytesPerSec, setLatestRxBytesPerSec] = createSignal<number>(0);
  const [latestTxBytesPerSec, setLatestTxBytesPerSec] = createSignal<number>(0);
  const [history, setHistory] = createSignal<TelemetrySample[]>([]);

  const [pollIntervalMs, setPollIntervalMs] = createSignal<number>(
    defaults.pollIntervalMs,
  );
  const [isPollingPaused, setIsPollingPaused] = createSignal<boolean>(false);
  const [lastUpdatedAt, setLastUpdatedAt] = createSignal<number | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [statusMessage, setStatusMessage] = createSignal<string | null>(null);

  const wan = createMemo(() => resolveWanSummary(interfaces()));

  const wifi = createMemo(() => {
    const secondaryRadios = aps()
      .filter((ap) => ap.status === 'online')
      .flatMap((ap) => ap.wifi);
    return [...gatewayWifi(), ...secondaryRadios];
  });

  const clients = createMemo(() =>
    buildClientsList(leases(), hints(), wifi(), devices()),
  );

  const pollSingleAp = async (
    ap: ManagedApRuntime,
    includeBoard: boolean,
  ): Promise<ManagedApRuntime> => {
    const apClient = apClients.get(ap.config.id);
    if (!apClient || !apClient.isAuthenticated()) {
      return ap;
    }

    try {
      const [apBoard, apInfo, apWifi] = await Promise.all([
        includeBoard || !ap.board
          ? apClient.getSystemBoard()
          : Promise.resolve(ap.board),
        apClient.getSystemInfo(),
        apClient.getWifiSnapshots(),
      ]);

      const taggedWifi = apWifi.map((radio) => ({
        ...radio,
        apId: ap.config.id,
        apName: ap.config.name,
      }));

      return {
        ...ap,
        status: 'online',
        error: null,
        board: apBoard,
        info: apInfo,
        wifi: taggedWifi,
        lastUpdatedAt: Date.now(),
      };
    } catch (err) {
      const isAuth = err instanceof UbusError && err.isAuthError;
      if (isAuth) {
        apClients.delete(ap.config.id);
        removeApSession(ap.config.id);
      }
      return {
        ...ap,
        status: isAuth ? 'disconnected' : 'error',
        error:
          err instanceof Error
            ? err.message
            : `Failed to poll ${ap.config.name}.`,
        wifi: isAuth ? [] : ap.wifi,
      };
    }
  };

  const fetchAll = async (includeBoard: boolean) => {
    const activeClient = client;
    if (!activeClient || !activeClient.isAuthenticated()) {
      return;
    }

    try {
      const currentAps = aps();
      const [
        boardResult,
        infoResult,
        cpuSnapshot,
        ifacesResult,
        devsResult,
        leasesResult,
        hintsResult,
        wifiResult,
        eventsResult,
        polledAps,
      ] = await Promise.all([
        includeBoard ? activeClient.getSystemBoard() : Promise.resolve(null),
        activeClient.getSystemInfo(),
        activeClient.readCpuStat(),
        activeClient.getInterfaces(),
        activeClient.getNetworkDevices(),
        activeClient.getDhcpLeases(),
        activeClient.getHostHints(),
        activeClient.getWifiSnapshots(),
        activeClient.getRecentEvents(),
        activeClient.mode === 'live'
          ? Promise.all(
              currentAps.map((ap) => pollSingleAp(ap, includeBoard)),
            )
          : Promise.resolve(currentAps),
      ]);

      const now = Date.now();

      let nextCpuPercent: number | null = null;
      let nextCpuStatSupported = false;
      if (cpuSnapshot) {
        nextCpuStatSupported = true;
        const previous = prevCpuSnapshot;
        if (previous) {
          const deltaTotal = cpuSnapshot.total - previous.total;
          const deltaIdle = cpuSnapshot.idle - previous.idle;
          if (deltaTotal > 0) {
            nextCpuPercent = Math.min(
              100,
              Math.max(0, (1 - deltaIdle / deltaTotal) * 100),
            );
          }
        }
        prevCpuSnapshot = cpuSnapshot;
      } else {
        prevCpuSnapshot = null;
      }

      const wanSummary = resolveWanSummary(ifacesResult);
      const wanDev = wanSummary.device ? devsResult[wanSummary.device] : null;
      const stats = wanDev?.statistics;
      let rxRate = 0;
      let txRate = 0;

      if (stats) {
        const prev = prevWanCounters;
        if (prev && now > prev.at) {
          const dtSec = (now - prev.at) / 1000;
          rxRate = Math.max(0, (stats.rx_bytes - prev.rx) / dtSec);
          txRate = Math.max(0, (stats.tx_bytes - prev.tx) / dtSec);
        }
        prevWanCounters = {
          rx: stats.rx_bytes,
          tx: stats.tx_bytes,
          at: now,
        };
      }

      const allWifiNow = [
        ...wifiResult,
        ...polledAps
          .filter((ap) => ap.status === 'online')
          .flatMap((ap) => ap.wifi),
      ];
      const mergedClients = buildClientsList(
        leasesResult,
        hintsResult,
        allWifiNow,
        devsResult,
      );
      const memoryUsedPercent = computeMemoryUsedPercent(infoResult);
      const load1m = decodeUbusLoad(infoResult.load[0]);

      batch(() => {
        if (boardResult) {
          setBoard(boardResult);
        }
        setCpuStatSupported(nextCpuStatSupported);
        setInfo(infoResult);
        setInterfaces(ifacesResult);
        setDevices(devsResult);
        setLeases(leasesResult);
        setHints(hintsResult);
        setGatewayWifi(wifiResult);
        if (activeClient.mode === 'live') {
          setAps(polledAps);
        }
        setEvents(eventsResult);
        setCpuPercent((prev) => nextCpuPercent ?? prev);
        setLatestRxBytesPerSec(rxRate);
        setLatestTxBytesPerSec(txRate);
        setLastUpdatedAt(now);
        setError(null);

        if (rebooting) {
          rebooting = false;
          setConnectionState('connected');
          setStatusMessage('Router is back online.');
        }

        setHistory((prev) => {
          const sample: TelemetrySample = {
            timestamp: now,
            cpuPercent: nextCpuPercent,
            memoryUsedPercent,
            load1m,
            rxBytesPerSec: rxRate,
            txBytesPerSec: txRate,
            clientsOnline: mergedClients.length,
          };
          return [...prev, sample].slice(-MAX_HISTORY_SAMPLES);
        });
      });
    } catch (err) {
      if (err instanceof UbusError && err.isAuthError) {
        const wasRebooting = rebooting;
        rebooting = false;
        clearGatewaySession();
        batch(() => {
          setConnectionState('disconnected');
          setError(
            wasRebooting
              ? 'Router finished rebooting and cleared the previous session. Please sign in again.'
              : err.message,
          );
        });
        return;
      }

      const message =
        err instanceof Error ? err.message : 'Failed to fetch router data.';
      setError(message);
    }
  };

  const connect = async (params: ConnectParams) => {
    if (client) {
      await client.logout();
    }
    for (const apClient of apClients.values()) {
      await apClient.logout();
    }
    apClients.clear();

    rebooting = false;
    prevCpuSnapshot = null;
    prevWanCounters = null;
    batch(() => {
      setConnectionState('connecting');
      setError(null);
      setStatusMessage(null);
      setMode(params.mode);
      setEndpoint(params.endpoint);
      setUsername(params.username);
    });

    const nextClient = createUbusClient(params.mode, params.endpoint);

    try {
      const session = await nextClient.login(params.username, params.password);
      client = nextClient;
      if (params.mode === 'live') {
        saveGatewaySession({
          mode: 'live',
          endpoint: params.endpoint,
          username: params.username,
          sessionId: session.ubus_rpc_session,
        });
      } else {
        clearGatewaySession();
      }
      batch(() => {
        setHistory([]);
        setCpuPercent(null);
        setLatestRxBytesPerSec(0);
        setLatestTxBytesPerSec(0);
        if (params.mode === 'mock') {
          setAps([createMockSecondaryAp()]);
        } else {
          // Restore any saved APs and their active session tokens if still present
          const savedApSessions = loadApSessions();
          const restoredAps = initialLiveAps().map((ap) => {
            const sid = savedApSessions[ap.config.id];
            if (sid) {
              const apClient = createApUbusClient(ap.config);
              apClient.restoreSession(sid);
              apClients.set(ap.config.id, apClient);
              return { ...ap, status: 'connecting' as const };
            }
            return ap;
          });
          setAps(restoredAps);
        }
        setConnectionState('connected');
      });
      await fetchAll(true);
    } catch (err) {
      client = null;
      batch(() => {
        setConnectionState('disconnected');
        setBoard(null);
        setInfo(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to authenticate with router.',
        );
      });
    }
  };

  const disconnect = async () => {
    rebooting = false;
    prevCpuSnapshot = null;
    prevWanCounters = null;
    clearGatewaySession();
    clearApSessions();
    if (client) {
      await client.logout();
      client = null;
    }
    for (const apClient of apClients.values()) {
      await apClient.logout();
    }
    apClients.clear();
    batch(() => {
      setConnectionState('disconnected');
      setBoard(null);
      setInfo(null);
      setInterfaces([]);
      setDevices({});
      setLeases({ dhcp_leases: [] });
      setHints({});
      setGatewayWifi([]);
      setEvents([]);
      setCpuPercent(null);
      setHistory([]);
      setLastUpdatedAt(null);
      setError(null);
      setStatusMessage(null);
    });
  };

  const addAp = async (params: AddApParams) => {
    const normalizedUrl = normalizeApUbusUrl(params.url);
    if (!normalizedUrl) {
      throw new Error('Access point URL is required.');
    }

    const config: ManagedApConfig = {
      id: `ap-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: params.name.trim() || normalizedUrl,
      url: normalizedUrl,
      username: params.username.trim() || 'root',
      useDevProxy: params.useDevProxy,
    };

    if (mode() === 'mock') {
      const mockAp: ManagedApRuntime = {
        ...createMockSecondaryAp(),
        config,
        wifi: [],
      };
      setAps((prev) => [...prev, mockAp]);
      return;
    }

    const apClient = createApUbusClient(config);
    const apSession = await apClient.login(config.username, params.password);
    apClients.set(config.id, apClient);
    saveApSession(config.id, apSession.ubus_rpc_session);

    const saved = [...loadSavedAps(), config];
    saveAps(saved);

    const draftRuntime: ManagedApRuntime = {
      config,
      status: 'connecting',
      error: null,
      board: null,
      info: null,
      wifi: [],
      lastUpdatedAt: null,
    };

    const hydrated = await pollSingleAp(draftRuntime, true);
    setAps((prev) => [...prev, hydrated]);
  };

  const connectAp = async (apId: string, password: string) => {
    const target = aps().find((a) => a.config.id === apId);
    if (!target) return;

    if (mode() === 'mock') {
      setAps((prev) =>
        prev.map((ap) =>
          ap.config.id === apId ? { ...ap, status: 'online', error: null } : ap,
        ),
      );
      return;
    }

    setAps((prev) =>
      prev.map((ap) =>
        ap.config.id === apId
          ? { ...ap, status: 'connecting', error: null }
          : ap,
      ),
    );

    const apClient = createApUbusClient(target.config);
    try {
      const apSession = await apClient.login(target.config.username, password);
      apClients.set(apId, apClient);
      saveApSession(apId, apSession.ubus_rpc_session);
      const hydrated = await pollSingleAp(target, true);
      setAps((prev) =>
        prev.map((ap) => (ap.config.id === apId ? hydrated : ap)),
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : `Could not connect to ${target.config.name}.`;
      setAps((prev) =>
        prev.map((ap) =>
          ap.config.id === apId
            ? { ...ap, status: 'error', error: message }
            : ap,
        ),
      );
      throw err;
    }
  };

  const disconnectAp = async (apId: string) => {
    const existing = apClients.get(apId);
    if (existing) {
      await existing.logout();
      apClients.delete(apId);
    }
    removeApSession(apId);
    setAps((prev) =>
      prev.map((ap) =>
        ap.config.id === apId
          ? { ...ap, status: 'disconnected', error: null, wifi: [] }
          : ap,
      ),
    );
  };

  const removeAp = async (apId: string) => {
    const existing = apClients.get(apId);
    if (existing) {
      await existing.logout();
      apClients.delete(apId);
    }
    removeApSession(apId);
    if (mode() === 'live') {
      saveAps(loadSavedAps().filter((a) => a.id !== apId));
    }
    setAps((prev) => prev.filter((ap) => ap.config.id !== apId));
  };

  const rebootAp = async (apId: string) => {
    const apClient = apClients.get(apId);
    if (apClient && apClient.isAuthenticated()) {
      await apClient.reboot();
      apClients.delete(apId);
    }
    removeApSession(apId);
    setAps((prev) =>
      prev.map((ap) =>
        ap.config.id === apId
          ? {
              ...ap,
              status: 'disconnected',
              error: 'Reboot initiated. Reconnect once the AP is back online.',
              wifi: [],
            }
          : ap,
      ),
    );
  };

  const refreshNow = async () => {
    await fetchAll(board() === null);
  };

  const triggerReboot = async () => {
    const activeClient = client;
    if (!activeClient || !activeClient.isAuthenticated()) {
      return;
    }

    batch(() => {
      setError(null);
      setStatusMessage('Sending reboot command to router...');
    });

    try {
      await activeClient.reboot();
      rebooting = true;
      prevCpuSnapshot = null;
      prevWanCounters = null;
      batch(() => {
        setConnectionState('rebooting');
        setStatusMessage(
          'Reboot initiated. Waiting for the router to come back online...',
        );
      });
    } catch (err) {
      batch(() => {
        setError(
          err instanceof Error ? err.message : 'Failed to reboot the router.',
        );
        setStatusMessage(null);
      });
    }
  };

  const togglePollingPaused = () => {
    setIsPollingPaused((prev) => !prev);
  };

  onMount(() => {
    const savedGw = loadGatewaySession();
    if (savedGw && savedGw.mode === 'live') {
      const nextClient = new HttpUbusClient(savedGw.endpoint);
      nextClient.restoreSession(savedGw.sessionId);
      client = nextClient;

      const savedApSessions = loadApSessions();
      const restoredAps = initialLiveAps().map((ap) => {
        const sid = savedApSessions[ap.config.id];
        if (sid) {
          const apClient = createApUbusClient(ap.config);
          apClient.restoreSession(sid);
          apClients.set(ap.config.id, apClient);
          return { ...ap, status: 'connecting' as const };
        }
        return ap;
      });

      batch(() => {
        setMode('live');
        setEndpoint(savedGw.endpoint);
        setUsername(savedGw.username);
        setAps(restoredAps);
        setConnectionState('connected');
      });
      void fetchAll(true);
      return;
    }

    if (defaults.mode === 'mock') {
      void connect({
        mode: 'mock',
        endpoint: defaults.endpoint,
        username: 'root',
        password: '',
      });
    }
  });

  createEffect(() => {
    const state = connectionState();
    const paused = isPollingPaused();
    const intervalMs = pollIntervalMs();

    const shouldPoll =
      (state === 'connected' && !paused) || state === 'rebooting';

    if (!shouldPoll) {
      return;
    }

    const timer = window.setInterval(() => {
      void fetchAll(false);
    }, intervalMs);

    onCleanup(() => {
      window.clearInterval(timer);
    });
  });

  return {
    get mode() {
      return mode();
    },
    get endpoint() {
      return endpoint();
    },
    get username() {
      return username();
    },
    get connectionState() {
      return connectionState();
    },
    get board() {
      return board();
    },
    get info() {
      return info();
    },
    get interfaces() {
      return interfaces();
    },
    get devices() {
      return devices();
    },
    get gatewayWifi() {
      return gatewayWifi();
    },
    get wifi() {
      return wifi();
    },
    get aps() {
      return aps();
    },
    get clients() {
      return clients();
    },
    get events() {
      return events();
    },
    get wan() {
      return wan();
    },
    get cpuPercent() {
      return cpuPercent();
    },
    get cpuStatSupported() {
      return cpuStatSupported();
    },
    get latestRxBytesPerSec() {
      return latestRxBytesPerSec();
    },
    get latestTxBytesPerSec() {
      return latestTxBytesPerSec();
    },
    get history() {
      return history();
    },
    get pollIntervalMs() {
      return pollIntervalMs();
    },
    get isPollingPaused() {
      return isPollingPaused();
    },
    get lastUpdatedAt() {
      return lastUpdatedAt();
    },
    get error() {
      return error();
    },
    get statusMessage() {
      return statusMessage();
    },
    setPollIntervalMs,
    togglePollingPaused,
    connect,
    disconnect,
    refreshNow,
    triggerReboot,
    addAp,
    connectAp,
    disconnectAp,
    removeAp,
    rebootAp,
  };
}
