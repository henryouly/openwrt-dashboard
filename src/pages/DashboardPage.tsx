import { createMemo, For, Match, Show, Switch } from 'solid-js';
import {
  IconAccessPoint,
  IconBell,
  IconChart,
  IconChip,
  IconClients,
  IconEthernet,
  IconGlobe,
  IconPower,
  IconPulse,
  IconShield,
  IconWifi,
} from '../components/Icons';
import { NetworkPath } from '../components/NetworkPath';
import { NavRoute } from '../components/Shell';
import { TrafficChart } from '../components/TrafficChart';
import { UseRouterDataResult } from '../hooks/useRouterData';
import {
  formatBitrate,
  formatBytes,
  formatLoad,
  formatPortSpeed,
  formatRelativeTime,
  formatUptime,
  frequencyToBand,
} from '../utils/format';

interface DashboardPageProps {
  data: UseRouterDataResult;
  onNavigate: (route: NavRoute, clientFilter?: 'all' | 'wifi' | 'wired') => void;
}

function MiniSpark(props: { values: number[]; color: string }) {
  const w = 72;
  const h = 24;

  const pts = createMemo(() => {
    if (props.values.length < 2) return null;
    const max = Math.max(1, ...props.values);
    return props.values
      .map((v, i) => {
        const x = (i / (props.values.length - 1)) * w;
        const y = h - (Math.max(0, v) / max) * (h - 4) - 2;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  });

  return (
    <Show when={pts()}>
      {(points) => (
        <svg class="mini-spark" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          <polyline
            fill="none"
            stroke={props.color}
            stroke-width="1.6"
            stroke-linejoin="round"
            stroke-linecap="round"
            points={points()}
          />
        </svg>
      )}
    </Show>
  );
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    const num = Number(part);
    if (!Number.isInteger(num) || num < 0 || num > 255) return null;
    result = ((result << 8) | num) >>> 0;
  }
  return result;
}

function ipInSubnet(ip: string, subnetIp: string, maskBits: number): boolean {
  if (maskBits <= 0 || maskBits > 32) return false;
  const ipInt = ipv4ToInt(ip);
  const subInt = ipv4ToInt(subnetIp);
  if (ipInt === null || subInt === null) return false;
  const mask = (0xffffffff << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (subInt & mask);
}

export function DashboardPage(props: DashboardPageProps) {
  const wifiClients = createMemo(() =>
    props.data.clients.filter((c) => c.connection === 'wifi'),
  );
  const gatewayWifiClients = createMemo(() =>
    wifiClients().filter((c) => !c.apId),
  );
  const wiredClients = createMemo(() =>
    props.data.clients.filter((c) => c.connection === 'wired'),
  );
  const onlineAps = createMemo(() =>
    props.data.aps.filter((ap) => ap.status === 'online'),
  );
  const apWifiClientsCount = createMemo(
    () => wifiClients().filter((c) => Boolean(c.apId)).length,
  );

  const downRate = createMemo(() =>
    formatBitrate(props.data.latestRxBytesPerSec),
  );
  const upRate = createMemo(() =>
    formatBitrate(props.data.latestTxBytesPerSec),
  );

  const memStats = createMemo(() => {
    const info = props.data.info;
    const total = info?.memory.total ?? 0;
    const available = info
      ? info.memory.available > 0
        ? info.memory.available
        : info.memory.free + info.memory.buffered + info.memory.cached
      : 0;
    const used = Math.max(0, total - available);
    const pct = total > 0 ? Math.round((used / total) * 100) : 0;
    const tone = pct >= 85 ? 'bad' : pct >= 68 ? 'warn' : 'ok';
    return { total, pct, tone };
  });

  const heroTone = () =>
    props.data.connectionState === 'rebooting'
      ? 'warn'
      : props.data.wan.online
        ? 'ok'
        : 'bad';

  const headline = () =>
    props.data.connectionState === 'rebooting'
      ? 'Router is rebooting…'
      : props.data.wan.online
        ? `Your internet is up, ${props.data.clients.length} ${props.data.clients.length === 1 ? 'device' : 'devices'} connected`
        : 'Internet connection is down';

  const physicalPorts = createMemo(() =>
    Object.entries(props.data.devices)
      .filter(([name, dev]) => {
        if (name === 'lo' || name.startsWith('br-') || dev.type === 'bridge') {
          return false;
        }
        return /^(eth|lan|wan|sfp)/i.test(name);
      })
      .slice(0, 6),
  );

  const dashboardRadios = createMemo(() =>
    props.data.gatewayWifi.length > 0 ? props.data.gatewayWifi : props.data.wifi,
  );

  const uniqueSsids = createMemo(() =>
    Array.from(
      new Set(
        props.data.wifi
          .map((radio) => radio.info.ssid?.trim())
          .filter((ssid): ssid is string => Boolean(ssid)),
      ),
    ),
  );

  const wifiExperience = createMemo(() => {
    const wifiSignals = wifiClients()
      .map((c) => c.signalDbm)
      .filter((s): s is number => s != null);
    if (wifiSignals.length === 0) return null;
    const avgDbm =
      wifiSignals.reduce((sum, val) => sum + val, 0) / wifiSignals.length;
    const score = Math.max(
      0,
      Math.min(100, Math.round(((avgDbm + 90) / 45) * 100)),
    );
    if (score >= 80) return { score, label: 'Excellent', tone: 'ok' as const };
    if (score >= 60) return { score, label: 'Good', tone: 'ok' as const };
    if (score >= 40) return { score, label: 'Fair', tone: 'warn' as const };
    return { score, label: 'Poor', tone: 'bad' as const };
  });

  const sortedAps = createMemo(() =>
    [...props.data.aps].sort(
      (a, b) =>
        Number(b.status === 'online') - Number(a.status === 'online') ||
        a.config.name.localeCompare(b.config.name),
    ),
  );

  const visibleNetworks = createMemo(() =>
    props.data.interfaces.filter(
      (iface) => iface.interface !== 'loopback' && iface.device !== 'lo',
    ),
  );

  const apBranches = createMemo(() =>
    props.data.aps.map((ap) => ({
      id: ap.config.id,
      name: ap.config.name,
      online: ap.status === 'online',
      clientCount: props.data.clients.filter((c) => c.apId === ap.config.id)
        .length,
    })),
  );

  return (
    <div class="page">
      <div class="page-header">
        <h1 class="page-title">Dashboard</h1>
      </div>

      {/* Hero Connectivity Card */}
      <section class={`hero-card tone-${heroTone()}`} aria-label="Internet status">
        <div>
          <div class={`hero-status tone-${heroTone()}`}>
            <span
              class={`dot dot-${heroTone()} ${props.data.wan.online && props.data.connectionState === 'connected' ? 'pulse' : ''}`}
            />
            {props.data.wan.online
              ? props.data.wan.uptime != null
                ? `Online for ${formatUptime(props.data.wan.uptime)}`
                : 'Online'
              : props.data.connectionState === 'rebooting'
                ? 'Rebooting'
                : 'Offline'}
          </div>

          <h2 class="hero-headline">{headline()}</h2>

          <Show when={props.data.wan.ip}>
            <p class="hero-wan-meta">
              {props.data.wan.name} <span class="mono">{props.data.wan.ip}</span>
              {props.data.wan.gateway ? ` · via ${props.data.wan.gateway}` : ''}
              {props.data.wan.proto
                ? ` · ${props.data.wan.proto.toUpperCase()}`
                : ''}
            </p>
          </Show>

          <div class="hero-rates">
            <div>
              <div class="rate-label">
                <span class="rate-swatch down" /> Download
              </div>
              <div class="rate-big">
                {downRate().value}
                <span class="rate-unit">{downRate().unit}</span>
              </div>
            </div>

            <div>
              <div class="rate-label">
                <span class="rate-swatch up" /> Upload
              </div>
              <div class="rate-big">
                {upRate().value}
                <span class="rate-unit">{upRate().unit}</span>
              </div>
            </div>
          </div>
        </div>

        <NetworkPath
          online={props.data.wan.online}
          gatewayName={props.data.board?.hostname ?? 'Gateway'}
          wifiCount={gatewayWifiClients().length}
          wiredCount={wiredClients().length}
          aps={apBranches()}
          onSelectClients={(filter) => props.onNavigate('clients', filter)}
          onSelectDevices={() => props.onNavigate('devices')}
        />
      </section>

      {/* 5-Column Divided KPI Strip */}
      <section class="kpi-strip" aria-label="Router health metrics">
        <div class="kpi-cell">
          <div class="kpi-label">
            <IconClients size={14} /> Devices online
          </div>
          <div class="kpi-main">
            <span class="kpi-value">{props.data.clients.length}</span>
            <MiniSpark
              values={props.data.history.map((s) => s.clientsOnline)}
              color="var(--muted)"
            />
          </div>
          <div class="kpi-sub">
            {wifiClients().length} WiFi &middot; {wiredClients().length} wired
          </div>
        </div>

        <div class="kpi-cell">
          <div class="kpi-label">
            <IconPulse size={14} /> CPU load
          </div>
          <div class="kpi-main">
            <span class="kpi-value">
              {props.data.info ? formatLoad(props.data.info.load[0]) : '—'}
            </span>
            <MiniSpark
              values={props.data.history.map((s) => s.load1m)}
              color="var(--muted)"
            />
          </div>
          <div class="kpi-sub">
            {props.data.info
              ? `${formatLoad(props.data.info.load[1])} · ${formatLoad(props.data.info.load[2])} over 5 / 15 min`
              : 'Waiting for router…'}
          </div>
        </div>

        <div class="kpi-cell">
          <div class="kpi-label">
            <IconChip size={14} /> Memory
          </div>
          <div class="kpi-main">
            <span class="kpi-value">{memStats().pct}%</span>
          </div>
          <div class="meter-track">
            <div
              class={`meter-fill tone-${memStats().tone}`}
              style={{ width: `${memStats().pct}%` }}
            />
          </div>
          <div class="kpi-sub">of {formatBytes(memStats().total)}</div>
        </div>

        <div class="kpi-cell">
          <div class="kpi-label">
            <IconPower size={14} /> Router up for
          </div>
          <div class="kpi-main">
            <span class="kpi-value">
              {props.data.info ? formatUptime(props.data.info.uptime) : '—'}
            </span>
          </div>
          <div class="kpi-sub">
            {props.data.board
              ? `OpenWrt ${props.data.board.release.version}`
              : '—'}
            {props.data.info?.root
              ? ` · ${formatBytes(props.data.info.root.free)} free`
              : ''}
          </div>
        </div>

        <div
          class="kpi-cell"
          style={{ cursor: 'pointer' }}
          onClick={() =>
            props.onNavigate(props.data.aps.length > 0 ? 'devices' : 'wifi')
          }
        >
          <div class="kpi-label">
            <Show
              when={props.data.aps.length > 0}
              fallback={
                <>
                  <IconWifi size={14} /> Wireless
                </>
              }
            >
              <IconAccessPoint size={14} /> Access points
            </Show>
          </div>
          <div class="kpi-main">
            <span class="kpi-value">
              <Show
                when={props.data.aps.length > 0}
                fallback={props.data.wifi.length}
              >
                {onlineAps().length}{' '}
                <span
                  style={{
                    'font-size': '13px',
                    'font-weight': '500',
                    color: 'var(--muted)',
                  }}
                >
                  of {props.data.aps.length} online
                </span>
              </Show>
            </span>
          </div>
          <div class="kpi-sub">
            {props.data.aps.length > 0
              ? `${apWifiClientsCount()} ${apWifiClientsCount() === 1 ? 'device' : 'devices'} on their WiFi`
              : props.data.wifi.length > 0
                ? `${props.data.wifi.map((w) => w.info.ssid || w.device).slice(0, 2).join(', ')}`
                : 'No active WiFi radios'}
          </div>
        </div>
      </section>

      {/* Main 3-Column Dashboard Grid (NetUI layout) */}
      <div class="dash-grid">
        {/* Internet Traffic (2 cols) */}
        <section class="card dash-span-2">
          <div class="card-header">
            <h3 class="card-title">
              <span class="card-title-icon">
                <IconChart size={14} />
              </span>
              Internet Traffic
            </h3>
            <div class="chart-legend">
              <span class="rate-label">
                <span class="rate-swatch down" /> Download
              </span>
              <span class="rate-label">
                <span class="rate-swatch up" /> Upload
              </span>
              <span class="faint-text">Live</span>
            </div>
          </div>
          <div class="card-body">
            <TrafficChart samples={props.data.history} />
          </div>
        </section>

        {/* Activity (1 col) */}
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">
              <span class="card-title-icon">
                <IconBell size={14} />
              </span>
              Activity
            </h3>
            <button
              type="button"
              class="link-btn"
              onClick={() => props.onNavigate('logs')}
            >
              System Log
            </button>
          </div>
          <div class="card-body">
            <Show
              when={props.data.events.length > 0}
              fallback={
                <p class="muted-text">No recent log events reported.</p>
              }
            >
              <div class="activity-list">
                <For each={props.data.events.slice(0, 5)}>
                  {(ev) => (
                    <div class="activity-row">
                      <span class={`activity-icon sev-${ev.severity}`}>
                        <Switch fallback={<IconBell size={13} />}>
                          <Match when={ev.category === 'wifi'}>
                            <IconWifi size={13} />
                          </Match>
                          <Match when={ev.category === 'auth'}>
                            <IconShield size={13} />
                          </Match>
                        </Switch>
                      </span>
                      <div class="activity-content">
                        <div class="activity-msg">{ev.message}</div>
                        <Show when={ev.detail}>
                          <div class="activity-detail">{ev.detail}</div>
                        </Show>
                      </div>
                      <span class="activity-time">
                        {formatRelativeTime(ev.timestamp)}
                      </span>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </section>

        {/* Connected Clients (2 cols) */}
        <section class="card dash-span-2">
          <div class="card-header">
            <h3 class="card-title">
              <span class="card-title-icon">
                <IconClients size={14} />
              </span>
              Connected Clients
            </h3>
            <button
              type="button"
              class="link-btn"
              onClick={() => props.onNavigate('clients', 'all')}
            >
              All Clients
            </button>
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Device</th>
                  <th>IP Address</th>
                  <th>Connection</th>
                  <th>Signal / Speed</th>
                </tr>
              </thead>
              <tbody>
                <Show
                  when={props.data.clients.length > 0}
                  fallback={
                    <tr>
                      <td colSpan={4} class="muted-text">
                        No active DHCP leases or wireless clients found.
                      </td>
                    </tr>
                  }
                >
                  <For each={props.data.clients.slice(0, 6)}>
                    {(client) => (
                      <tr>
                        <td>
                          <strong>{client.name}</strong>
                        </td>
                        <td class="mono muted-text">{client.ip}</td>
                        <td>
                          <span
                            class={`pill ${client.connection === 'wifi' ? 'pill-accent' : ''}`}
                          >
                            {client.connection === 'wifi'
                              ? `${client.ssid ?? 'WiFi'} (${client.band ?? ''})${client.apName ? ` · ${client.apName}` : ''}`
                              : 'Wired'}
                          </span>
                        </td>
                        <td class="muted-text">
                          {client.signalDbm != null
                            ? `${client.signalDbm} dBm`
                            : 'Ethernet'}
                        </td>
                      </tr>
                    )}
                  </For>
                </Show>
              </tbody>
            </table>
          </div>
        </section>

        {/* Dedicated WiFi Card (1 col) */}
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">
              <span class="card-title-icon">
                <IconWifi size={14} />
              </span>
              WiFi
            </h3>
            <button
              type="button"
              class="link-btn"
              onClick={() => props.onNavigate('wifi')}
            >
              Manage
            </button>
          </div>
          <div class="card-body wifi-card-body">
            <Show
              when={dashboardRadios().length > 0}
              fallback={
                <p class="muted-text">No wireless radios on this router.</p>
              }
            >
              <ul class="dash-list" aria-label="Radios">
                <For each={dashboardRadios()}>
                  {(radio) => {
                    const band = frequencyToBand(radio.info.frequency);
                    const ch = radio.info.channel
                      ? `Ch ${radio.info.channel}`
                      : null;
                    const width = radio.info.htmodes?.[0] ?? null;
                    const detail = [ch, width, radio.apName]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <li class="dash-list-row">
                        <span class="dot dot-ok" />
                        <span class="wifi-radio-band">{band}</span>
                        <span class="dash-list-meta">
                          {detail || radio.device}
                        </span>
                        <span class="dash-list-count">
                          {radio.stations.length}{' '}
                          {radio.stations.length === 1 ? 'device' : 'devices'}
                        </span>
                      </li>
                    );
                  }}
                </For>
              </ul>

              <Show
                when={uniqueSsids().length > 0}
                fallback={
                  <p class="muted-text">No WiFi networks configured.</p>
                }
              >
                <div class="wifi-ssid-pills">
                  <For each={uniqueSsids()}>
                    {(ssid) => (
                      <button
                        type="button"
                        class="pill pill-accent wifi-ssid-btn"
                        onClick={() => props.onNavigate('wifi')}
                      >
                        {ssid}
                      </button>
                    )}
                  </For>
                </div>
              </Show>

              <Show when={wifiExperience()}>
                {(exp) => (
                  <div class="wifi-exp-row">
                    <span class="muted-text">WiFi experience</span>
                    <span class={`pill pill-${exp().tone}`}>
                      {exp().score} &middot; {exp().label}
                    </span>
                  </div>
                )}
              </Show>
            </Show>
          </div>
        </section>

        {/* Dedicated Ports Card (1 col when APs exist, 2 cols otherwise) */}
        <section
          class={`card ${sortedAps().length > 0 ? '' : 'dash-span-2'}`}
        >
          <div class="card-header">
            <h3 class="card-title">
              <span class="card-title-icon">
                <IconEthernet size={14} />
              </span>
              Ethernet Ports
            </h3>
            <button
              type="button"
              class="link-btn"
              onClick={() => props.onNavigate('network')}
            >
              Manage
            </button>
          </div>
          <div class="card-body">
            <Show
              when={physicalPorts().length > 0}
              fallback={
                <p class="muted-text">No physical Ethernet ports reported.</p>
              }
            >
              <div class="port-panel">
                <For each={physicalPorts()}>
                  {([name, dev]) => {
                    const isUp = Boolean(dev.up && dev.carrier !== false);
                    return (
                      <div class={`port-tile ${isUp ? 'up' : ''}`}>
                        <div class="port-jack">
                          <span class="port-led" />
                        </div>
                        <span class="port-name">{name}</span>
                        <span class="port-speed">
                          {isUp ? formatPortSpeed(dev.speed) : 'Down'}
                        </span>
                      </div>
                    );
                  }}
                </For>
              </div>
            </Show>
          </div>
        </section>

        {/* Dedicated Access Points Card (1 col, when APs exist) */}
        <Show when={sortedAps().length > 0}>
          <section class="card">
            <div class="card-header">
              <h3 class="card-title">
                <span class="card-title-icon">
                  <IconAccessPoint size={14} />
                </span>
                Access Points
              </h3>
              <button
                type="button"
                class="link-btn"
                onClick={() => props.onNavigate('devices')}
              >
                Devices
              </button>
            </div>
            <div class="card-body">
              <ul class="dash-list" aria-label="Access Points">
                <For each={sortedAps()}>
                  {(ap) => {
                    const isOnline = ap.status === 'online';
                    const apTone = isOnline
                      ? 'ok'
                      : ap.status === 'connecting'
                        ? 'warn'
                        : 'bad';
                    const apClients = () =>
                      props.data.clients.filter((c) => c.apId === ap.config.id)
                        .length;
                    return (
                      <li>
                        <button
                          type="button"
                          class="dash-list-row dash-list-btn"
                          onClick={() => props.onNavigate('devices')}
                        >
                          <span class={`dot dot-${apTone}`} />
                          <span class="dash-list-name">{ap.config.name}</span>
                          <span class="dash-list-meta">
                            {isOnline
                              ? 'Monitored'
                              : ap.status === 'connecting'
                                ? 'Connecting…'
                                : 'Offline'}
                          </span>
                          <span class="pill">
                            {isOnline ? apClients() : '—'}
                          </span>
                        </button>
                      </li>
                    );
                  }}
                </For>
              </ul>
            </div>
          </section>
        </Show>

        {/* Dedicated Networks Card (1 col) */}
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">
              <span class="card-title-icon">
                <IconGlobe size={14} />
              </span>
              Networks
            </h3>
            <button
              type="button"
              class="link-btn"
              onClick={() => props.onNavigate('network')}
            >
              Manage
            </button>
          </div>
          <div class="card-body">
            <Show
              when={visibleNetworks().length > 0}
              fallback={
                <p class="muted-text">No network interfaces reported.</p>
              }
            >
              <ul class="dash-list" aria-label="Networks">
                <For each={visibleNetworks()}>
                  {(iface) => {
                    const ip4 = iface['ipv4-address']?.[0];
                    const isWanIface = /^wan/i.test(iface.interface);
                    const matchedClients = () =>
                      ip4
                        ? props.data.clients.filter((c) =>
                            ipInSubnet(c.ip, ip4.address, ip4.mask),
                          ).length
                        : 0;
                    const subLabel = ip4
                      ? `${ip4.address}/${ip4.mask}`
                      : (iface.l3_device ?? iface.device ?? iface.proto ?? '—');
                    const rightLabel = () =>
                      !isWanIface || matchedClients() > 0
                        ? `${matchedClients()} ${matchedClients() === 1 ? 'device' : 'devices'}`
                        : (iface.proto?.toUpperCase() ??
                            (iface.up ? 'Up' : 'Down'));

                    return (
                      <li>
                        <button
                          type="button"
                          class="dash-list-row dash-list-btn network-list-row"
                          onClick={() => props.onNavigate('network')}
                        >
                          <span
                            class={`dot dot-${iface.up ? 'ok' : 'bad'}`}
                          />
                          <div class="network-list-info">
                            <div class="dash-list-name">
                              {iface.interface.toUpperCase()}
                            </div>
                            <div class="mono dash-list-meta">{subLabel}</div>
                          </div>
                          <span class="dash-list-count">{rightLabel()}</span>
                        </button>
                      </li>
                    );
                  }}
                </For>
              </ul>
            </Show>
          </div>
        </section>
      </div>
    </div>
  );
}
