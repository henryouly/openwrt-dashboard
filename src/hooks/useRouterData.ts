import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  const defaults = useRef(getDefaultConnectionSettings()).current;

  const clientRef = useRef<UbusClient | null>(null);
  const apClientsRef = useRef<Map<string, HttpUbusClient>>(new Map());
  const prevCpuSnapshotRef = useRef<ProcStatCpuSnapshot | null>(null);
  const prevWanCountersRef = useRef<{
    rx: number;
    tx: number;
    at: number;
  } | null>(null);
  const rebootingRef = useRef(false);

  const [mode, setMode] = useState<UbusMode>(defaults.mode);
  const [endpoint, setEndpoint] = useState<string>(defaults.endpoint);
  const [username, setUsername] = useState<string>('root');
  const [connectionState, setConnectionState] =
    useState<ConnectionState>('disconnected');

  const [board, setBoard] = useState<SystemBoardInfo | null>(null);
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [interfaces, setInterfaces] = useState<NetworkInterfaceStatus[]>([]);
  const [devices, setDevices] = useState<NetworkDeviceStatusMap>({});
  const [leases, setLeases] = useState<DhcpLeasesResponse>({ dhcp_leases: [] });
  const [hints, setHints] = useState<HostHintsMap>({});
  const [gatewayWifi, setGatewayWifi] = useState<WifiInterfaceSnapshot[]>([]);
  const [aps, setAps] = useState<ManagedApRuntime[]>(() =>
    defaults.mode === 'mock' ? [createMockSecondaryAp()] : initialLiveAps(),
  );
  const [events, setEvents] = useState<ActivityEvent[]>([]);

  const [cpuPercent, setCpuPercent] = useState<number | null>(null);
  const [cpuStatSupported, setCpuStatSupported] = useState<boolean>(true);
  const [latestRxBytesPerSec, setLatestRxBytesPerSec] = useState<number>(0);
  const [latestTxBytesPerSec, setLatestTxBytesPerSec] = useState<number>(0);
  const [history, setHistory] = useState<TelemetrySample[]>([]);

  const [pollIntervalMs, setPollIntervalMs] = useState<number>(
    defaults.pollIntervalMs,
  );
  const [isPollingPaused, setIsPollingPaused] = useState<boolean>(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const wan = useMemo(() => resolveWanSummary(interfaces), [interfaces]);

  const wifi = useMemo(() => {
    const secondaryRadios = aps
      .filter((ap) => ap.status === 'online')
      .flatMap((ap) => ap.wifi);
    return [...gatewayWifi, ...secondaryRadios];
  }, [gatewayWifi, aps]);

  const clients = useMemo(
    () => buildClientsList(leases, hints, wifi, devices),
    [leases, hints, wifi, devices],
  );

  const pollSingleAp = useCallback(
    async (ap: ManagedApRuntime, includeBoard: boolean): Promise<ManagedApRuntime> => {
      const apClient = apClientsRef.current.get(ap.config.id);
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
          apClientsRef.current.delete(ap.config.id);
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
    },
    [],
  );

  const apsRef = useRef(aps);
  apsRef.current = aps;

  const fetchAll = useCallback(
    async (includeBoard: boolean) => {
      const client = clientRef.current;
      if (!client || !client.isAuthenticated()) {
        return;
      }

      try {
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
          includeBoard ? client.getSystemBoard() : Promise.resolve(null),
          client.getSystemInfo(),
          client.readCpuStat(),
          client.getInterfaces(),
          client.getNetworkDevices(),
          client.getDhcpLeases(),
          client.getHostHints(),
          client.getWifiSnapshots(),
          client.getRecentEvents(),
          client.mode === 'live'
            ? Promise.all(
                apsRef.current.map((ap) => pollSingleAp(ap, includeBoard)),
              )
            : Promise.resolve(apsRef.current),
        ]);

        if (boardResult) {
          setBoard(boardResult);
        }

        const now = Date.now();

        let nextCpuPercent: number | null = null;
        if (cpuSnapshot) {
          setCpuStatSupported(true);
          const previous = prevCpuSnapshotRef.current;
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
          prevCpuSnapshotRef.current = cpuSnapshot;
        } else {
          setCpuStatSupported(false);
          prevCpuSnapshotRef.current = null;
        }

        const wanSummary = resolveWanSummary(ifacesResult);
        const wanDev = wanSummary.device ? devsResult[wanSummary.device] : null;
        const stats = wanDev?.statistics;
        let rxRate = 0;
        let txRate = 0;

        if (stats) {
          const prev = prevWanCountersRef.current;
          if (prev && now > prev.at) {
            const dtSec = (now - prev.at) / 1000;
            rxRate = Math.max(0, (stats.rx_bytes - prev.rx) / dtSec);
            txRate = Math.max(0, (stats.tx_bytes - prev.tx) / dtSec);
          }
          prevWanCountersRef.current = {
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

        setInfo(infoResult);
        setInterfaces(ifacesResult);
        setDevices(devsResult);
        setLeases(leasesResult);
        setHints(hintsResult);
        setGatewayWifi(wifiResult);
        if (client.mode === 'live') {
          setAps(polledAps);
        }
        setEvents(eventsResult);
        setCpuPercent((prev) => nextCpuPercent ?? prev);
        setLatestRxBytesPerSec(rxRate);
        setLatestTxBytesPerSec(txRate);
        setLastUpdatedAt(now);
        setError(null);

        if (rebootingRef.current) {
          rebootingRef.current = false;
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
      } catch (err) {
        if (err instanceof UbusError && err.isAuthError) {
          const wasRebooting = rebootingRef.current;
          rebootingRef.current = false;
          clearGatewaySession();
          setConnectionState('disconnected');
          setError(
            wasRebooting
              ? 'Router finished rebooting and cleared the previous session. Please sign in again.'
              : err.message,
          );
          return;
        }

        const message =
          err instanceof Error ? err.message : 'Failed to fetch router data.';
        setError(message);
      }
    },
    [pollSingleAp],
  );

  const connect = useCallback(
    async (params: ConnectParams) => {
      if (clientRef.current) {
        await clientRef.current.logout();
      }
      for (const apClient of apClientsRef.current.values()) {
        await apClient.logout();
      }
      apClientsRef.current.clear();

      rebootingRef.current = false;
      prevCpuSnapshotRef.current = null;
      prevWanCountersRef.current = null;
      setConnectionState('connecting');
      setError(null);
      setStatusMessage(null);
      setMode(params.mode);
      setEndpoint(params.endpoint);
      setUsername(params.username);

      const client = createUbusClient(params.mode, params.endpoint);

      try {
        const session = await client.login(params.username, params.password);
        clientRef.current = client;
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
              apClientsRef.current.set(ap.config.id, apClient);
              return { ...ap, status: 'connecting' as const };
            }
            return ap;
          });
          apsRef.current = restoredAps;
          setAps(restoredAps);
        }
        setConnectionState('connected');
        await fetchAll(true);
      } catch (err) {
        clientRef.current = null;
        setConnectionState('disconnected');
        setBoard(null);
        setInfo(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to authenticate with router.',
        );
      }
    },
    [fetchAll],
  );

  const disconnect = useCallback(async () => {
    rebootingRef.current = false;
    prevCpuSnapshotRef.current = null;
    prevWanCountersRef.current = null;
    clearGatewaySession();
    clearApSessions();
    if (clientRef.current) {
      await clientRef.current.logout();
      clientRef.current = null;
    }
    for (const apClient of apClientsRef.current.values()) {
      await apClient.logout();
    }
    apClientsRef.current.clear();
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
  }, []);

  const addAp = useCallback(
    async (params: AddApParams) => {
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

      if (mode === 'mock') {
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
      apClientsRef.current.set(config.id, apClient);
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
    },
    [mode, pollSingleAp],
  );

  const connectAp = useCallback(
    async (apId: string, password: string) => {
      const target = apsRef.current.find((a) => a.config.id === apId);
      if (!target) return;

      if (mode === 'mock') {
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
        apClientsRef.current.set(apId, apClient);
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
    },
    [mode, pollSingleAp],
  );

  const disconnectAp = useCallback(async (apId: string) => {
    const existing = apClientsRef.current.get(apId);
    if (existing) {
      await existing.logout();
      apClientsRef.current.delete(apId);
    }
    removeApSession(apId);
    setAps((prev) =>
      prev.map((ap) =>
        ap.config.id === apId
          ? { ...ap, status: 'disconnected', error: null, wifi: [] }
          : ap,
      ),
    );
  }, []);

  const removeAp = useCallback(
    async (apId: string) => {
      const existing = apClientsRef.current.get(apId);
      if (existing) {
        await existing.logout();
        apClientsRef.current.delete(apId);
      }
      removeApSession(apId);
      if (mode === 'live') {
        saveAps(loadSavedAps().filter((a) => a.id !== apId));
      }
      setAps((prev) => prev.filter((ap) => ap.config.id !== apId));
    },
    [mode],
  );

  const rebootAp = useCallback(async (apId: string) => {
    const apClient = apClientsRef.current.get(apId);
    if (apClient && apClient.isAuthenticated()) {
      await apClient.reboot();
      apClientsRef.current.delete(apId);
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
  }, []);

  const refreshNow = useCallback(async () => {
    await fetchAll(board === null);
  }, [board, fetchAll]);

  const triggerReboot = useCallback(async () => {
    const client = clientRef.current;
    if (!client || !client.isAuthenticated()) {
      return;
    }

    setError(null);
    setStatusMessage('Sending reboot command to router...');

    try {
      await client.reboot();
      rebootingRef.current = true;
      prevCpuSnapshotRef.current = null;
      prevWanCountersRef.current = null;
      setConnectionState('rebooting');
      setStatusMessage(
        'Reboot initiated. Waiting for the router to come back online...',
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to reboot the router.',
      );
      setStatusMessage(null);
    }
  }, []);

  const togglePollingPaused = useCallback(() => {
    setIsPollingPaused((prev) => !prev);
  }, []);

  useEffect(() => {
    const savedGw = loadGatewaySession();
    if (savedGw && savedGw.mode === 'live') {
      const client = new HttpUbusClient(savedGw.endpoint);
      client.restoreSession(savedGw.sessionId);
      clientRef.current = client;

      const savedApSessions = loadApSessions();
      const restoredAps = initialLiveAps().map((ap) => {
        const sid = savedApSessions[ap.config.id];
        if (sid) {
          const apClient = createApUbusClient(ap.config);
          apClient.restoreSession(sid);
          apClientsRef.current.set(ap.config.id, apClient);
          return { ...ap, status: 'connecting' as const };
        }
        return ap;
      });

      apsRef.current = restoredAps;
      setMode('live');
      setEndpoint(savedGw.endpoint);
      setUsername(savedGw.username);
      setAps(restoredAps);
      setConnectionState('connected');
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
  }, [connect, defaults.endpoint, defaults.mode, fetchAll]);

  useEffect(() => {
    const shouldPoll =
      (connectionState === 'connected' && !isPollingPaused) ||
      connectionState === 'rebooting';

    if (!shouldPoll) {
      return;
    }

    const timer = window.setInterval(() => {
      void fetchAll(false);
    }, pollIntervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [connectionState, isPollingPaused, pollIntervalMs, fetchAll]);

  return {
    mode,
    endpoint,
    username,
    connectionState,
    board,
    info,
    interfaces,
    devices,
    gatewayWifi,
    wifi,
    aps,
    clients,
    events,
    wan,
    cpuPercent,
    cpuStatSupported,
    latestRxBytesPerSec,
    latestTxBytesPerSec,
    history,
    pollIntervalMs,
    isPollingPaused,
    lastUpdatedAt,
    error,
    statusMessage,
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
