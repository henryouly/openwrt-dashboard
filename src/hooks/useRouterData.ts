import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUbusClient,
  getDefaultConnectionSettings,
  UbusClient,
} from '../api';
import {
  ActivityEvent,
  ClientDevice,
  DhcpLeasesResponse,
  HostHintsMap,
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
import { decodeUbusLoad, frequencyToBand } from '../utils/format';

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
  wifi: WifiInterfaceSnapshot[];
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
  wifi: WifiInterfaceSnapshot[],
  devices: NetworkDeviceStatusMap,
): ClientDevice[] {
  const byMac = new Map<string, ClientDevice>();
  const routerMacs = new Set<string>();
  for (const dev of Object.values(devices)) {
    if (dev.macaddr) routerMacs.add(dev.macaddr.toUpperCase());
  }

  // 1. Seed from wireless stations first (known live Wi-Fi clients)
  for (const radio of wifi) {
    const band = frequencyToBand(radio.info.frequency);
    const ssid = radio.info.ssid || radio.device;
    for (const sta of radio.stations) {
      const mac = sta.mac.toUpperCase();
      if (routerMacs.has(mac)) continue;
      byMac.set(mac, {
        mac,
        name: mac,
        ip: '—',
        connection: 'wifi',
        ssid,
        band,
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
    const hostname = lease.hostname && lease.hostname !== '*' ? lease.hostname : undefined;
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
      if (hint.name && (existing.name === existing.mac || existing.name === existing.ip)) {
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

export function useRouterData(): UseRouterDataResult {
  const defaults = useRef(getDefaultConnectionSettings()).current;

  const clientRef = useRef<UbusClient | null>(null);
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
  const [wifi, setWifi] = useState<WifiInterfaceSnapshot[]>([]);
  const [clients, setClients] = useState<ClientDevice[]>([]);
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

  const fetchAll = useCallback(async (includeBoard: boolean) => {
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
      ]);

      if (boardResult) {
        setBoard(boardResult);
      }

      const now = Date.now();

      // CPU % delta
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

      // Live WAN throughput delta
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

      const mergedClients = buildClientsList(
        leasesResult,
        hintsResult,
        wifiResult,
        devsResult,
      );
      const memoryUsedPercent = computeMemoryUsedPercent(infoResult);
      const load1m = decodeUbusLoad(infoResult.load[0]);

      setInfo(infoResult);
      setInterfaces(ifacesResult);
      setDevices(devsResult);
      setWifi(wifiResult);
      setClients(mergedClients);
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
  }, []);

  const connect = useCallback(
    async (params: ConnectParams) => {
      if (clientRef.current) {
        await clientRef.current.logout();
      }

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
        await client.login(params.username, params.password);
        clientRef.current = client;
        setHistory([]);
        setCpuPercent(null);
        setLatestRxBytesPerSec(0);
        setLatestTxBytesPerSec(0);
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
    if (clientRef.current) {
      await clientRef.current.logout();
      clientRef.current = null;
    }
    setConnectionState('disconnected');
    setBoard(null);
    setInfo(null);
    setInterfaces([]);
    setDevices({});
    setWifi([]);
    setClients([]);
    setEvents([]);
    setCpuPercent(null);
    setHistory([]);
    setLastUpdatedAt(null);
    setError(null);
    setStatusMessage(null);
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
    if (defaults.mode === 'mock') {
      void connect({
        mode: 'mock',
        endpoint: defaults.endpoint,
        username: 'root',
        password: '',
      });
    }
  }, [connect, defaults.endpoint, defaults.mode]);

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
    wifi,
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
  };
}
