export type UbusMode = 'mock' | 'live';

export interface UbusConnectionConfig {
  mode: UbusMode;
  endpoint: string;
  username: string;
  password: string;
}

export interface UbusRpcRequest {
  jsonrpc: '2.0';
  id: number;
  method: 'call';
  params: [string, string, string, Record<string, unknown>];
}

export interface UbusRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface UbusRpcResponse<T = unknown> {
  jsonrpc: '2.0';
  id: number;
  result?: [number] | [number, T];
  error?: UbusRpcErrorObject;
}

export interface UbusSession {
  ubus_rpc_session: string;
  timeout: number;
  expires: number;
  acls?: Record<string, unknown>;
  data?: {
    username?: string;
    [key: string]: unknown;
  };
}

export interface SystemReleaseInfo {
  distribution: string;
  version: string;
  revision: string;
  target: string;
  description: string;
}

export interface SystemBoardInfo {
  kernel: string;
  hostname: string;
  system: string;
  model: string;
  board_name: string;
  rootfs_type?: string;
  release: SystemReleaseInfo;
}

export interface SystemMemoryInfo {
  total: number;
  free: number;
  shared: number;
  buffered: number;
  available: number;
  cached: number;
}

export interface SystemSwapInfo {
  total: number;
  free: number;
}

export interface SystemMountInfo {
  total: number;
  free: number;
  used: number;
  avail: number;
}

export interface SystemInfo {
  localtime: number;
  uptime: number;
  /** Fixed-point 1m, 5m, 15m load averages scaled by 65536 (1 << 16). */
  load: [number, number, number];
  memory: SystemMemoryInfo;
  swap: SystemSwapInfo;
  root?: SystemMountInfo;
  tmp?: SystemMountInfo;
}

export interface ProcStatCpuSnapshot {
  idle: number;
  total: number;
}

export interface InterfaceAddress {
  address: string;
  mask: number;
}

export interface InterfaceRoute {
  target: string;
  mask: number;
  nexthop?: string;
  source?: string;
}

export interface NetworkInterfaceStatus {
  interface: string;
  up: boolean;
  pending?: boolean;
  available?: boolean;
  autostart?: boolean;
  proto?: string;
  device?: string;
  l3_device?: string;
  uptime?: number;
  'ipv4-address'?: InterfaceAddress[];
  'ipv6-address'?: InterfaceAddress[];
  route?: InterfaceRoute[];
  'dns-server'?: string[];
}

export interface NetworkDeviceStatistics {
  rx_bytes: number;
  tx_bytes: number;
  rx_packets?: number;
  tx_packets?: number;
  rx_errors?: number;
  tx_errors?: number;
}

export interface NetworkDeviceStatus {
  external?: boolean;
  present?: boolean;
  type?: string;
  up: boolean;
  carrier?: boolean;
  mtu?: number;
  speed?: string;
  macaddr?: string;
  statistics?: NetworkDeviceStatistics;
}

export type NetworkDeviceStatusMap = Record<string, NetworkDeviceStatus>;

export interface DhcpLeaseEntry {
  expires?: number;
  macaddr: string;
  ipaddr: string;
  hostname?: string;
}

export interface DhcpLeasesResponse {
  dhcp_leases?: DhcpLeaseEntry[];
  dhcp6_leases?: Array<{
    expires?: number;
    duid?: string;
    ip6addr?: string;
    hostname?: string;
  }>;
}

export interface HostHintEntry {
  name?: string;
  ipaddrs?: string[];
  ip6addrs?: string[];
}

export type HostHintsMap = Record<string, HostHintEntry>;

export interface WifiEncryptionInfo {
  enabled?: boolean;
  description?: string;
  wpa?: number[];
  authentication?: string[];
  ciphers?: string[];
}

export interface WifiRadioInfo {
  device: string;
  phy?: string;
  ssid?: string;
  bssid?: string;
  country?: string;
  mode?: string;
  channel?: number;
  frequency?: number;
  txpower?: number;
  signal?: number;
  noise?: number;
  bitrate?: number;
  quality?: number;
  quality_max?: number;
  encryption?: WifiEncryptionInfo;
  htmodes?: string[];
}

export interface WifiStationEntry {
  mac: string;
  signal?: number;
  noise?: number;
  inactive?: number;
  connected_time?: number;
  rx?: { rate?: number; bytes?: number };
  tx?: { rate?: number; bytes?: number };
}

export interface WifiInterfaceSnapshot {
  device: string;
  info: WifiRadioInfo;
  stations: WifiStationEntry[];
  apId?: string;
  apName?: string;
}

export interface ManagedApConfig {
  id: string;
  name: string;
  url: string;
  username: string;
  useDevProxy: boolean;
}

export type ApConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'online'
  | 'error';

export interface ManagedApRuntime {
  config: ManagedApConfig;
  status: ApConnectionStatus;
  error: string | null;
  board: SystemBoardInfo | null;
  info: SystemInfo | null;
  wifi: WifiInterfaceSnapshot[];
  lastUpdatedAt: number | null;
}

export interface ClientDevice {
  mac: string;
  name: string;
  ip: string;
  ipv6?: string;
  connection: 'wifi' | 'wired';
  ssid?: string;
  band?: string;
  apId?: string;
  apName?: string;
  signalDbm?: number;
  rxRateMbps?: number;
  txRateMbps?: number;
  leaseExpires?: number;
  online: boolean;
}

export interface ActivityEvent {
  id: string;
  timestamp: number;
  severity: 'info' | 'ok' | 'warn' | 'bad';
  category: 'wifi' | 'system' | 'network' | 'auth';
  message: string;
  detail?: string;
}

export interface TelemetrySample {
  timestamp: number;
  cpuPercent: number | null;
  memoryUsedPercent: number;
  load1m: number;
  rxBytesPerSec: number;
  txBytesPerSec: number;
  clientsOnline: number;
}

export class UbusError extends Error {
  readonly ubusCode?: number;
  readonly httpStatus?: number;
  readonly isAuthError: boolean;

  constructor(
    message: string,
    options?: {
      ubusCode?: number;
      httpStatus?: number;
      isAuthError?: boolean;
    },
  ) {
    super(message);
    this.name = 'UbusError';
    this.ubusCode = options?.ubusCode;
    this.httpStatus = options?.httpStatus;
    this.isAuthError = options?.isAuthError ?? false;
  }
}
