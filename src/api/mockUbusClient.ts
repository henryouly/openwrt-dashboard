import {
  ActivityEvent,
  DhcpLeasesResponse,
  HostHintsMap,
  ManagedApRuntime,
  NetworkDeviceStatusMap,
  NetworkInterfaceStatus,
  ProcStatCpuSnapshot,
  SystemBoardInfo,
  SystemInfo,
  UbusError,
  UbusMode,
  UbusSession,
  WifiInterfaceSnapshot,
} from '../types/ubus';
import { UbusClient } from './ubusClient';

export function createMockSecondaryAp(): ManagedApRuntime {
  const now = Date.now();
  return {
    config: {
      id: 'mock-office-ap',
      name: 'Office AP',
      url: 'https://192.168.1.2/ubus',
      username: 'root',
      useDevProxy: false,
    },
    status: 'online',
    error: null,
    lastUpdatedAt: now,
    board: {
      kernel: '6.6.73',
      hostname: 'office-ap',
      system: 'ARMv8 Processor rev 4',
      model: 'TP-Link EAP615-Wall (Mock)',
      board_name: 'tplink,eap615-wall-v1',
      release: {
        distribution: 'OpenWrt',
        version: '24.10.0',
        revision: 'r28427-6df0e3d02a',
        target: 'mediatek/mt7622',
        description: 'OpenWrt 24.10.0 r28427-6df0e3d02a',
      },
    },
    info: {
      localtime: Math.floor(now / 1000),
      uptime: 3 * 86400 + 2 * 3600 + 11 * 60,
      load: [Math.round(0.08 * 65536), Math.round(0.09 * 65536), Math.round(0.07 * 65536)],
      memory: {
        total: 256 * 1024 * 1024,
        free: 120 * 1024 * 1024,
        shared: 2 * 1024 * 1024,
        buffered: 14 * 1024 * 1024,
        available: 168 * 1024 * 1024,
        cached: 34 * 1024 * 1024,
      },
      swap: { total: 0, free: 0 },
    },
    wifi: [
      {
        device: 'phy1-ap0',
        apId: 'mock-office-ap',
        apName: 'Office AP',
        info: {
          device: 'phy1-ap0',
          ssid: 'Home',
          bssid: '94:83:C4:2B:99:11',
          mode: 'Master',
          channel: 149,
          frequency: 5745,
          txpower: 20,
          noise: -94,
          encryption: { enabled: true, description: 'WPA3 SAE (CCMP)' },
        },
        stations: [
          {
            mac: 'E4:5F:01:30:A8:14',
            signal: -52,
            noise: -94,
            rx: { rate: 866700 },
            tx: { rate: 1200000 },
          },
          {
            mac: 'DC:A6:32:88:1F:20',
            signal: -59,
            noise: -94,
            rx: { rate: 433300 },
            tx: { rate: 576000 },
          },
        ],
      },
    ],
  };
}

const LOAD_SCALE = 65536;
const TOTAL_RAM_BYTES = 1024 * 1024 * 1024; // 1 GiB
const REBOOT_DURATION_MS = 6000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export class MockUbusClient implements UbusClient {
  readonly mode: UbusMode = 'mock';
  readonly endpoint = 'mock://openwrt.local/ubus';

  private sessionId: string | null = null;
  private bootTimestampMs =
    Date.now() - (3 * 86400 + 4 * 3600 + 19 * 60) * 1000;
  private rebootUntilMs = 0;

  private cpuUsageRatio = 0.14;
  private cpuIdleTicks = 1_240_000;
  private cpuTotalTicks = 1_480_000;
  private load1m = 0.16;
  private load5m = 0.14;
  private load15m = 0.12;
  private memoryUsedRatio = 0.31;

  // Cumulative WAN/LAN byte counters for realistic live throughput deltas
  private wanRxBytes = 84_200_000_000;
  private wanTxBytes = 14_600_000_000;
  private lanRxBytes = 19_400_000_000;
  private lanTxBytes = 89_800_000_000;
  private lastByteTickMs = Date.now();
  private rxPhase = 0.4;

  isAuthenticated(): boolean {
    return this.sessionId !== null;
  }

  async login(username: string, _password: string): Promise<UbusSession> {
    await delay(140);

    if (!username.trim()) {
      throw new UbusError('Username is required.', { isAuthError: true });
    }

    this.sessionId = 'mock-session-a9f4c201e7b84d12';
    return {
      ubus_rpc_session: this.sessionId,
      timeout: 300,
      expires: 300,
      data: { username },
    };
  }

  async logout(): Promise<void> {
    await delay(50);
    this.sessionId = null;
  }

  async getSystemBoard(): Promise<SystemBoardInfo> {
    await this.ensureOnlineAndAuthed(60);

    return {
      kernel: '6.6.73',
      hostname: 'home-router',
      system: 'ARMv8 Processor rev 4 (4 cores @ 2.0 GHz)',
      model: 'GL.iNet GL-MT6000 (Mock)',
      board_name: 'glinet,gl-mt6000',
      rootfs_type: 'squashfs',
      release: {
        distribution: 'OpenWrt',
        version: '24.10.0',
        revision: 'r28427-6df0e3d02a',
        target: 'mediatek/filogic',
        description: 'OpenWrt 24.10.0 r28427-6df0e3d02a',
      },
    };
  }

  async getSystemInfo(): Promise<SystemInfo> {
    await this.ensureOnlineAndAuthed(70);
    this.advanceSimulation();

    const nowSec = Math.floor(Date.now() / 1000);
    const uptime = Math.max(
      0,
      Math.floor((Date.now() - this.bootTimestampMs) / 1000),
    );

    const usedBytes = Math.round(TOTAL_RAM_BYTES * this.memoryUsedRatio);
    const bufferedBytes = Math.round(TOTAL_RAM_BYTES * 0.055);
    const cachedBytes = Math.round(TOTAL_RAM_BYTES * 0.145);
    const sharedBytes = Math.round(TOTAL_RAM_BYTES * 0.015);
    const freeBytes = Math.max(
      0,
      TOTAL_RAM_BYTES - usedBytes - bufferedBytes - cachedBytes,
    );
    const availableBytes = Math.max(0, TOTAL_RAM_BYTES - usedBytes);

    return {
      localtime: nowSec,
      uptime,
      load: [
        Math.round(this.load1m * LOAD_SCALE),
        Math.round(this.load5m * LOAD_SCALE),
        Math.round(this.load15m * LOAD_SCALE),
      ],
      memory: {
        total: TOTAL_RAM_BYTES,
        free: freeBytes,
        shared: sharedBytes,
        buffered: bufferedBytes,
        available: availableBytes,
        cached: cachedBytes,
      },
      swap: { total: 0, free: 0 },
      root: {
        total: 128 * 1024 * 1024,
        used: 44 * 1024 * 1024,
        free: 84 * 1024 * 1024,
        avail: 84 * 1024 * 1024,
      },
      tmp: {
        total: 512 * 1024 * 1024,
        used: 18 * 1024 * 1024,
        free: 494 * 1024 * 1024,
        avail: 494 * 1024 * 1024,
      },
    };
  }

  async readCpuStat(): Promise<ProcStatCpuSnapshot | null> {
    await this.ensureOnlineAndAuthed(30);

    const deltaTotal = 1200;
    const deltaBusy = Math.round(deltaTotal * this.cpuUsageRatio);
    const deltaIdle = deltaTotal - deltaBusy;

    this.cpuTotalTicks += deltaTotal;
    this.cpuIdleTicks += deltaIdle;

    return {
      idle: this.cpuIdleTicks,
      total: this.cpuTotalTicks,
    };
  }

  async getInterfaces(): Promise<NetworkInterfaceStatus[]> {
    await this.ensureOnlineAndAuthed(40);
    const uptime = Math.max(
      0,
      Math.floor((Date.now() - this.bootTimestampMs) / 1000),
    );

    return [
      {
        interface: 'wan',
        up: true,
        proto: 'dhcp',
        device: 'eth1',
        l3_device: 'eth1',
        uptime,
        'ipv4-address': [{ address: '203.0.113.45', mask: 24 }],
        route: [{ target: '0.0.0.0', mask: 0, nexthop: '203.0.113.1' }],
        'dns-server': ['1.1.1.1', '9.9.9.9'],
      },
      {
        interface: 'lan',
        up: true,
        proto: 'static',
        device: 'br-lan',
        l3_device: 'br-lan',
        uptime,
        'ipv4-address': [{ address: '192.168.1.1', mask: 24 }],
        'ipv6-address': [{ address: 'fd42:1080:cafe::1', mask: 60 }],
      },
      {
        interface: 'guest',
        up: true,
        proto: 'static',
        device: 'br-guest',
        l3_device: 'br-guest',
        uptime,
        'ipv4-address': [{ address: '192.168.30.1', mask: 24 }],
      },
    ];
  }

  async getNetworkDevices(): Promise<NetworkDeviceStatusMap> {
    await this.ensureOnlineAndAuthed(40);
    this.advanceByteCounters();

    return {
      eth1: {
        type: 'Network device',
        up: true,
        carrier: true,
        speed: '2500F',
        mtu: 1500,
        macaddr: '94:83:C4:1A:22:01',
        statistics: {
          rx_bytes: Math.round(this.wanRxBytes),
          tx_bytes: Math.round(this.wanTxBytes),
          rx_packets: 61_200_410,
          tx_packets: 28_410_922,
        },
      },
      lan1: {
        type: 'Network device',
        up: true,
        carrier: true,
        speed: '2500F',
        mtu: 1500,
        macaddr: '94:83:C4:1A:22:02',
        statistics: {
          rx_bytes: 12_800_000_000,
          tx_bytes: 54_100_000_000,
        },
      },
      lan2: {
        type: 'Network device',
        up: true,
        carrier: true,
        speed: '1000F',
        mtu: 1500,
        macaddr: '94:83:C4:1A:22:03',
        statistics: {
          rx_bytes: 4_300_000_000,
          tx_bytes: 18_700_000_000,
        },
      },
      lan3: {
        type: 'Network device',
        up: true,
        carrier: true,
        speed: '1000F',
        mtu: 1500,
        macaddr: '94:83:C4:1A:22:04',
        statistics: {
          rx_bytes: 2_300_000_000,
          tx_bytes: 9_100_000_000,
        },
      },
      lan4: {
        type: 'Network device',
        up: false,
        carrier: false,
        mtu: 1500,
        macaddr: '94:83:C4:1A:22:05',
        statistics: { rx_bytes: 0, tx_bytes: 0 },
      },
      'br-lan': {
        type: 'bridge',
        up: true,
        carrier: true,
        mtu: 1500,
        macaddr: '94:83:C4:1A:22:02',
        statistics: {
          rx_bytes: Math.round(this.lanRxBytes),
          tx_bytes: Math.round(this.lanTxBytes),
        },
      },
    };
  }

  async getDhcpLeases(): Promise<DhcpLeasesResponse> {
    await this.ensureOnlineAndAuthed(30);
    return {
      dhcp_leases: [
        {
          macaddr: 'A4:83:E7:12:40:11',
          ipaddr: '192.168.1.101',
          hostname: 'macbook-pro',
          expires: 38210,
        },
        {
          macaddr: 'DC:A6:32:88:1F:20',
          ipaddr: '192.168.1.104',
          hostname: 'home-server',
          expires: 41200,
        },
        {
          macaddr: 'F0:18:98:4B:90:C2',
          ipaddr: '192.168.1.112',
          hostname: 'iphone-henry',
          expires: 29140,
        },
        {
          macaddr: '3C:22:FB:9A:01:77',
          ipaddr: '192.168.1.118',
          hostname: 'ipad-air',
          expires: 18420,
        },
        {
          macaddr: '74:DA:38:61:C0:09',
          ipaddr: '192.168.1.125',
          hostname: 'livingroom-tv',
          expires: 33400,
        },
        {
          macaddr: 'B8:27:EB:55:21:9E',
          ipaddr: '192.168.1.132',
          hostname: 'nas-box',
          expires: 42100,
        },
        {
          macaddr: '60:01:94:2D:71:AA',
          ipaddr: '192.168.1.148',
          hostname: 'doorbell-cam',
          expires: 12900,
        },
        {
          macaddr: '50:02:91:7B:44:8F',
          ipaddr: '192.168.1.153',
          hostname: 'smart-plug',
          expires: 11200,
        },
        {
          macaddr: 'E4:5F:01:30:A8:14',
          ipaddr: '192.168.1.160',
          hostname: 'desktop-pc',
          expires: 39800,
        },
      ],
    };
  }

  async getHostHints(): Promise<HostHintsMap> {
    await this.ensureOnlineAndAuthed(20);
    return {
      'DC:A6:32:88:1F:20': {
        name: 'home-server',
        ipaddrs: ['192.168.1.104'],
      },
      'B8:27:EB:55:21:9E': {
        name: 'nas-box',
        ipaddrs: ['192.168.1.132'],
      },
      'E4:5F:01:30:A8:14': {
        name: 'desktop-pc',
        ipaddrs: ['192.168.1.160'],
      },
    };
  }

  async getWifiSnapshots(): Promise<WifiInterfaceSnapshot[]> {
    await this.ensureOnlineAndAuthed(40);
    return [
      {
        device: 'phy1-ap0',
        info: {
          device: 'phy1-ap0',
          phy: 'phy1',
          ssid: 'Home',
          bssid: '94:83:C4:1A:22:11',
          mode: 'Master',
          channel: 36,
          frequency: 5180,
          txpower: 23,
          noise: -92,
          bitrate: 1200000,
          encryption: { enabled: true, description: 'WPA3 SAE (CCMP)' },
        },
        stations: [
          {
            mac: 'A4:83:E7:12:40:11',
            signal: -51,
            noise: -92,
            connected_time: 14820,
            rx: { rate: 866700 },
            tx: { rate: 1200000 },
          },
          {
            mac: 'F0:18:98:4B:90:C2',
            signal: -58,
            noise: -92,
            connected_time: 5400,
            rx: { rate: 600400 },
            tx: { rate: 720000 },
          },
          {
            mac: '3C:22:FB:9A:01:77',
            signal: -63,
            noise: -92,
            connected_time: 2140,
            rx: { rate: 433300 },
            tx: { rate: 576000 },
          },
          {
            mac: '74:DA:38:61:C0:09',
            signal: -67,
            noise: -92,
            connected_time: 86400,
            rx: { rate: 300000 },
            tx: { rate: 400000 },
          },
        ],
      },
      {
        device: 'phy0-ap0',
        info: {
          device: 'phy0-ap0',
          phy: 'phy0',
          ssid: 'Home-IoT',
          bssid: '94:83:C4:1A:22:10',
          mode: 'Master',
          channel: 6,
          frequency: 2437,
          txpower: 20,
          noise: -90,
          bitrate: 144400,
          encryption: { enabled: true, description: 'WPA2 PSK (CCMP)' },
        },
        stations: [
          {
            mac: '60:01:94:2D:71:AA',
            signal: -69,
            noise: -90,
            connected_time: 192400,
            rx: { rate: 72200 },
            tx: { rate: 72200 },
          },
          {
            mac: '50:02:91:7B:44:8F',
            signal: -74,
            noise: -90,
            connected_time: 251000,
            rx: { rate: 54000 },
            tx: { rate: 65000 },
          },
        ],
      },
    ];
  }

  async getRecentEvents(): Promise<ActivityEvent[]> {
    await this.ensureOnlineAndAuthed(30);
    const now = Date.now();
    return [
      {
        id: 'ev-1',
        timestamp: now - 45_000,
        severity: 'ok',
        category: 'wifi',
        message: 'ipad-air connected to Home (5 GHz)',
        detail: 'Signal -63 dBm · Channel 36',
      },
      {
        id: 'ev-2',
        timestamp: now - 190_000,
        severity: 'info',
        category: 'wifi',
        message: 'iphone-henry roamed to Home (5 GHz)',
        detail: 'Signal -58 dBm · 802.11ax',
      },
      {
        id: 'ev-3',
        timestamp: now - 3_600_000,
        severity: 'info',
        category: 'auth',
        message: 'Admin login over SSH from desktop-pc (192.168.1.160)',
      },
      {
        id: 'ev-4',
        timestamp: now - 7_200_000,
        severity: 'warn',
        category: 'wifi',
        message: '6a:20:b1:44:0e:93 failed authentication on Home (5 GHz)',
        detail: 'Wrong Wi-Fi passphrase',
      },
      {
        id: 'ev-5',
        timestamp: now - 28_800_000,
        severity: 'ok',
        category: 'network',
        message: 'WAN lease renewed (203.0.113.45 via 203.0.113.1)',
      },
      {
        id: 'ev-6',
        timestamp: now - 79_200_000,
        severity: 'info',
        category: 'wifi',
        message: 'doorbell-cam connected to Home-IoT (2.4 GHz)',
      },
    ];
  }

  async reboot(): Promise<void> {
    await this.ensureOnlineAndAuthed(120);
    const now = Date.now();
    this.rebootUntilMs = now + REBOOT_DURATION_MS;
    this.bootTimestampMs = this.rebootUntilMs;
    this.cpuUsageRatio = 0.28;
    this.load1m = 0.42;
    this.memoryUsedRatio = 0.24;
  }

  private async ensureOnlineAndAuthed(latencyMs: number): Promise<void> {
    await delay(latencyMs);

    if (!this.sessionId) {
      throw new UbusError('Not authenticated.', { isAuthError: true });
    }

    if (Date.now() < this.rebootUntilMs) {
      const remainingSec = Math.ceil((this.rebootUntilMs - Date.now()) / 1000);
      throw new UbusError(
        `Simulated router is rebooting (back online in ~${remainingSec}s)...`,
      );
    }
  }

  private advanceSimulation(): void {
    const cpuDelta = (Math.random() - 0.48) * 0.06;
    this.cpuUsageRatio = clamp(this.cpuUsageRatio + cpuDelta, 0.04, 0.78);

    const targetLoad1m = this.cpuUsageRatio * 1.15 + Math.random() * 0.05;
    this.load1m = clamp(this.load1m * 0.72 + targetLoad1m * 0.28, 0.04, 3.2);
    this.load5m = clamp(this.load5m * 0.9 + this.load1m * 0.1, 0.04, 2.8);
    this.load15m = clamp(this.load15m * 0.95 + this.load5m * 0.05, 0.04, 2.5);

    const memDelta = (Math.random() - 0.5) * 0.012;
    this.memoryUsedRatio = clamp(this.memoryUsedRatio + memDelta, 0.22, 0.72);
  }

  private advanceByteCounters(): void {
    const now = Date.now();
    const elapsedSec = Math.max(0.25, (now - this.lastByteTickMs) / 1000);
    this.lastByteTickMs = now;
    this.rxPhase += 0.55;

    // Smooth wave around ~36 Mbps down, ~6.5 Mbps up
    const rxMbps =
      34 + Math.sin(this.rxPhase) * 12 + (Math.random() - 0.5) * 7;
    const txMbps =
      6.4 + Math.cos(this.rxPhase * 0.7) * 2.1 + (Math.random() - 0.5) * 1.4;

    const rxBytesDelta = Math.max(0.2, rxMbps) * 125_000 * elapsedSec;
    const txBytesDelta = Math.max(0.1, txMbps) * 125_000 * elapsedSec;

    this.wanRxBytes += rxBytesDelta;
    this.wanTxBytes += txBytesDelta;
    this.lanTxBytes += rxBytesDelta;
    this.lanRxBytes += txBytesDelta;
  }
}
