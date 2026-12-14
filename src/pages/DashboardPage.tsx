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

function MiniSpark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const w = 72;
  const h = 24;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - (Math.max(0, v) / max) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg className="mini-spark" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pts}
      />
    </svg>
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

export function DashboardPage({ data, onNavigate }: DashboardPageProps) {
  const {
    board,
    info,
    interfaces,
    wan,
    clients,
    gatewayWifi,
    wifi,
    aps,
    devices,
    events,
    history,
    latestRxBytesPerSec,
    latestTxBytesPerSec,
    connectionState,
  } = data;

  const wifiClients = clients.filter((c) => c.connection === 'wifi');
  const gatewayWifiClients = wifiClients.filter((c) => !c.apId);
  const wiredClients = clients.filter((c) => c.connection === 'wired');
  const onlineAps = aps.filter((ap) => ap.status === 'online');
  const apWifiClientsCount = wifiClients.filter((c) => Boolean(c.apId)).length;

  const downRate = formatBitrate(latestRxBytesPerSec);
  const upRate = formatBitrate(latestTxBytesPerSec);

  const memTotal = info?.memory.total ?? 0;
  const memAvailable = info
    ? info.memory.available > 0
      ? info.memory.available
      : info.memory.free + info.memory.buffered + info.memory.cached
    : 0;
  const memUsed = Math.max(0, memTotal - memAvailable);
  const memPct = memTotal > 0 ? Math.round((memUsed / memTotal) * 100) : 0;
  const memTone = memPct >= 85 ? 'bad' : memPct >= 68 ? 'warn' : 'ok';

  const heroTone =
    connectionState === 'rebooting' ? 'warn' : wan.online ? 'ok' : 'bad';

  const headline =
    connectionState === 'rebooting'
      ? 'Router is rebooting…'
      : wan.online
        ? `Your internet is up, ${clients.length} ${clients.length === 1 ? 'device' : 'devices'} connected`
        : 'Internet connection is down';

  const physicalPorts = Object.entries(devices)
    .filter(([name, dev]) => {
      if (name === 'lo' || name.startsWith('br-') || dev.type === 'bridge') {
        return false;
      }
      return /^(eth|lan|wan|sfp)/i.test(name);
    })
    .slice(0, 6);

  const dashboardRadios = gatewayWifi.length > 0 ? gatewayWifi : wifi;
  const uniqueSsids = Array.from(
    new Set(
      wifi
        .map((radio) => radio.info.ssid?.trim())
        .filter((ssid): ssid is string => Boolean(ssid)),
    ),
  );

  const wifiSignals = wifiClients
    .map((c) => c.signalDbm)
    .filter((s): s is number => s != null);
  const wifiExperience = (() => {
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
  })();

  const sortedAps = [...aps].sort(
    (a, b) =>
      Number(b.status === 'online') - Number(a.status === 'online') ||
      a.config.name.localeCompare(b.config.name),
  );

  const visibleNetworks = interfaces.filter(
    (iface) => iface.interface !== 'loopback' && iface.device !== 'lo',
  );

  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
      </div>

      {/* Hero Connectivity Card */}
      <section className={`hero-card tone-${heroTone}`} aria-label="Internet status">
        <div>
          <div className={`hero-status tone-${heroTone}`}>
            <span
              className={`dot dot-${heroTone} ${wan.online && connectionState === 'connected' ? 'pulse' : ''}`}
            />
            {wan.online
              ? wan.uptime != null
                ? `Online for ${formatUptime(wan.uptime)}`
                : 'Online'
              : connectionState === 'rebooting'
                ? 'Rebooting'
                : 'Offline'}
          </div>

          <h2 className="hero-headline">{headline}</h2>

          {wan.ip && (
            <p className="hero-wan-meta">
              {wan.name} <span className="mono">{wan.ip}</span>
              {wan.gateway ? ` · via ${wan.gateway}` : ''}
              {wan.proto ? ` · ${wan.proto.toUpperCase()}` : ''}
            </p>
          )}

          <div className="hero-rates">
            <div>
              <div className="rate-label">
                <span className="rate-swatch down" /> Download
              </div>
              <div className="rate-big">
                {downRate.value}
                <span className="rate-unit">{downRate.unit}</span>
              </div>
            </div>

            <div>
              <div className="rate-label">
                <span className="rate-swatch up" /> Upload
              </div>
              <div className="rate-big">
                {upRate.value}
                <span className="rate-unit">{upRate.unit}</span>
              </div>
            </div>
          </div>
        </div>

        <NetworkPath
          online={wan.online}
          gatewayName={board?.hostname ?? 'Gateway'}
          wifiCount={gatewayWifiClients.length}
          wiredCount={wiredClients.length}
          aps={aps.map((ap) => ({
            id: ap.config.id,
            name: ap.config.name,
            online: ap.status === 'online',
            clientCount: clients.filter((c) => c.apId === ap.config.id).length,
          }))}
          onSelectClients={(filter) => onNavigate('clients', filter)}
          onSelectDevices={() => onNavigate('devices')}
        />
      </section>

      {/* 5-Column Divided KPI Strip */}
      <section className="kpi-strip" aria-label="Router health metrics">
        <div className="kpi-cell">
          <div className="kpi-label">
            <IconClients size={14} /> Devices online
          </div>
          <div className="kpi-main">
            <span className="kpi-value">{clients.length}</span>
            <MiniSpark
              values={history.map((s) => s.clientsOnline)}
              color="var(--muted)"
            />
          </div>
          <div className="kpi-sub">
            {wifiClients.length} WiFi &middot; {wiredClients.length} wired
          </div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-label">
            <IconPulse size={14} /> CPU load
          </div>
          <div className="kpi-main">
            <span className="kpi-value">
              {info ? formatLoad(info.load[0]) : '—'}
            </span>
            <MiniSpark
              values={history.map((s) => s.load1m)}
              color="var(--muted)"
            />
          </div>
          <div className="kpi-sub">
            {info
              ? `${formatLoad(info.load[1])} · ${formatLoad(info.load[2])} over 5 / 15 min`
              : 'Waiting for router…'}
          </div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-label">
            <IconChip size={14} /> Memory
          </div>
          <div className="kpi-main">
            <span className="kpi-value">{memPct}%</span>
          </div>
          <div className="meter-track">
            <div
              className={`meter-fill tone-${memTone}`}
              style={{ width: `${memPct}%` }}
            />
          </div>
          <div className="kpi-sub">of {formatBytes(memTotal)}</div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-label">
            <IconPower size={14} /> Router up for
          </div>
          <div className="kpi-main">
            <span className="kpi-value">
              {info ? formatUptime(info.uptime) : '—'}
            </span>
          </div>
          <div className="kpi-sub">
            {board ? `OpenWrt ${board.release.version}` : '—'}
            {info?.root ? ` · ${formatBytes(info.root.free)} free` : ''}
          </div>
        </div>

        <div
          className="kpi-cell"
          style={{ cursor: 'pointer' }}
          onClick={() => onNavigate(aps.length > 0 ? 'devices' : 'wifi')}
        >
          <div className="kpi-label">
            {aps.length > 0 ? (
              <>
                <IconAccessPoint size={14} /> Access points
              </>
            ) : (
              <>
                <IconWifi size={14} /> Wireless
              </>
            )}
          </div>
          <div className="kpi-main">
            <span className="kpi-value">
              {aps.length > 0 ? (
                <>
                  {onlineAps.length}{' '}
                  <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--muted)' }}>
                    of {aps.length} online
                  </span>
                </>
              ) : (
                wifi.length
              )}
            </span>
          </div>
          <div className="kpi-sub">
            {aps.length > 0
              ? `${apWifiClientsCount} ${apWifiClientsCount === 1 ? 'device' : 'devices'} on their WiFi`
              : wifi.length > 0
                ? `${wifi.map((w) => w.info.ssid || w.device).slice(0, 2).join(', ')}`
                : 'No active WiFi radios'}
          </div>
        </div>
      </section>

      {/* Main 3-Column Dashboard Grid (NetUI layout) */}
      <div className="dash-grid">
        {/* Internet Traffic (2 cols) */}
        <section className="card dash-span-2">
          <div className="card-header">
            <h3 className="card-title">
              <span className="card-title-icon">
                <IconChart size={14} />
              </span>
              Internet Traffic
            </h3>
            <div className="chart-legend">
              <span className="rate-label">
                <span className="rate-swatch down" /> Download
              </span>
              <span className="rate-label">
                <span className="rate-swatch up" /> Upload
              </span>
              <span className="faint-text">Live</span>
            </div>
          </div>
          <div className="card-body">
            <TrafficChart samples={history} />
          </div>
        </section>

        {/* Activity (1 col) */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">
              <span className="card-title-icon">
                <IconBell size={14} />
              </span>
              Activity
            </h3>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('logs')}
            >
              System Log
            </button>
          </div>
          <div className="card-body">
            {events.length === 0 ? (
              <p className="muted-text">No recent log events reported.</p>
            ) : (
              <div className="activity-list">
                {events.slice(0, 5).map((ev) => (
                  <div key={ev.id} className="activity-row">
                    <span className={`activity-icon sev-${ev.severity}`}>
                      {ev.category === 'wifi' ? (
                        <IconWifi size={13} />
                      ) : ev.category === 'auth' ? (
                        <IconShield size={13} />
                      ) : (
                        <IconBell size={13} />
                      )}
                    </span>
                    <div className="activity-content">
                      <div className="activity-msg">{ev.message}</div>
                      {ev.detail && (
                        <div className="activity-detail">{ev.detail}</div>
                      )}
                    </div>
                    <span className="activity-time">
                      {formatRelativeTime(ev.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Connected Clients (2 cols) */}
        <section className="card dash-span-2">
          <div className="card-header">
            <h3 className="card-title">
              <span className="card-title-icon">
                <IconClients size={14} />
              </span>
              Connected Clients
            </h3>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('clients', 'all')}
            >
              All Clients
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Device</th>
                  <th>IP Address</th>
                  <th>Connection</th>
                  <th>Signal / Speed</th>
                </tr>
              </thead>
              <tbody>
                {clients.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="muted-text">
                      No active DHCP leases or wireless clients found.
                    </td>
                  </tr>
                ) : (
                  clients.slice(0, 6).map((client) => (
                    <tr key={client.mac}>
                      <td>
                        <strong>{client.name}</strong>
                      </td>
                      <td className="mono muted-text">{client.ip}</td>
                      <td>
                        <span
                          className={`pill ${client.connection === 'wifi' ? 'pill-accent' : ''}`}
                        >
                          {client.connection === 'wifi'
                            ? `${client.ssid ?? 'WiFi'} (${client.band ?? ''})${client.apName ? ` · ${client.apName}` : ''}`
                            : 'Wired'}
                        </span>
                      </td>
                      <td className="muted-text">
                        {client.signalDbm != null
                          ? `${client.signalDbm} dBm`
                          : 'Ethernet'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Dedicated WiFi Card (1 col) */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">
              <span className="card-title-icon">
                <IconWifi size={14} />
              </span>
              WiFi
            </h3>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('wifi')}
            >
              Manage
            </button>
          </div>
          <div className="card-body wifi-card-body">
            {dashboardRadios.length === 0 ? (
              <p className="muted-text">No wireless radios on this router.</p>
            ) : (
              <>
                <ul className="dash-list" aria-label="Radios">
                  {dashboardRadios.map((radio) => {
                    const band = frequencyToBand(radio.info.frequency);
                    const ch = radio.info.channel
                      ? `Ch ${radio.info.channel}`
                      : null;
                    const width = radio.info.htmodes?.[0] ?? null;
                    const detail = [ch, width, radio.apName]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <li
                        key={`${radio.apId ?? 'gw'}-${radio.device}`}
                        className="dash-list-row"
                      >
                        <span className="dot dot-ok" />
                        <span className="wifi-radio-band">{band}</span>
                        <span className="dash-list-meta">
                          {detail || radio.device}
                        </span>
                        <span className="dash-list-count">
                          {radio.stations.length}{' '}
                          {radio.stations.length === 1 ? 'device' : 'devices'}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                {uniqueSsids.length > 0 ? (
                  <div className="wifi-ssid-pills">
                    {uniqueSsids.map((ssid) => (
                      <button
                        key={ssid}
                        type="button"
                        className="pill pill-accent wifi-ssid-btn"
                        onClick={() => onNavigate('wifi')}
                      >
                        {ssid}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="muted-text">No WiFi networks configured.</p>
                )}

                {wifiExperience && (
                  <div className="wifi-exp-row">
                    <span className="muted-text">WiFi experience</span>
                    <span className={`pill pill-${wifiExperience.tone}`}>
                      {wifiExperience.score} &middot; {wifiExperience.label}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* Dedicated Ports Card (1 col when APs exist, 2 cols otherwise) */}
        <section
          className={`card ${sortedAps.length > 0 ? '' : 'dash-span-2'}`}
        >
          <div className="card-header">
            <h3 className="card-title">
              <span className="card-title-icon">
                <IconEthernet size={14} />
              </span>
              Ethernet Ports
            </h3>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('network')}
            >
              Manage
            </button>
          </div>
          <div className="card-body">
            {physicalPorts.length === 0 ? (
              <p className="muted-text">No physical Ethernet ports reported.</p>
            ) : (
              <div className="port-panel">
                {physicalPorts.map(([name, dev]) => {
                  const isUp = Boolean(dev.up && dev.carrier !== false);
                  return (
                    <div
                      key={name}
                      className={`port-tile ${isUp ? 'up' : ''}`}
                    >
                      <div className="port-jack">
                        <span className="port-led" />
                      </div>
                      <span className="port-name">{name}</span>
                      <span className="port-speed">
                        {isUp ? formatPortSpeed(dev.speed) : 'Down'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Dedicated Access Points Card (1 col, when APs exist) */}
        {sortedAps.length > 0 && (
          <section className="card">
            <div className="card-header">
              <h3 className="card-title">
                <span className="card-title-icon">
                  <IconAccessPoint size={14} />
                </span>
                Access Points
              </h3>
              <button
                type="button"
                className="link-btn"
                onClick={() => onNavigate('devices')}
              >
                Devices
              </button>
            </div>
            <div className="card-body">
              <ul className="dash-list" aria-label="Access Points">
                {sortedAps.map((ap) => {
                  const isOnline = ap.status === 'online';
                  const apTone = isOnline
                    ? 'ok'
                    : ap.status === 'connecting'
                      ? 'warn'
                      : 'bad';
                  const apClients = clients.filter(
                    (c) => c.apId === ap.config.id,
                  ).length;
                  return (
                    <li key={ap.config.id}>
                      <button
                        type="button"
                        className="dash-list-row dash-list-btn"
                        onClick={() => onNavigate('devices')}
                      >
                        <span className={`dot dot-${apTone}`} />
                        <span className="dash-list-name">{ap.config.name}</span>
                        <span className="dash-list-meta">
                          {isOnline
                            ? 'Monitored'
                            : ap.status === 'connecting'
                              ? 'Connecting…'
                              : 'Offline'}
                        </span>
                        <span className="pill">
                          {isOnline ? apClients : '—'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        )}

        {/* Dedicated Networks Card (1 col) */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">
              <span className="card-title-icon">
                <IconGlobe size={14} />
              </span>
              Networks
            </h3>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('network')}
            >
              Manage
            </button>
          </div>
          <div className="card-body">
            {visibleNetworks.length === 0 ? (
              <p className="muted-text">No network interfaces reported.</p>
            ) : (
              <ul className="dash-list" aria-label="Networks">
                {visibleNetworks.map((iface) => {
                  const ip4 = iface['ipv4-address']?.[0];
                  const isWanIface = /^wan/i.test(iface.interface);
                  const matchedClients = ip4
                    ? clients.filter((c) =>
                        ipInSubnet(c.ip, ip4.address, ip4.mask),
                      ).length
                    : 0;
                  const subLabel = ip4
                    ? `${ip4.address}/${ip4.mask}`
                    : (iface.l3_device ?? iface.device ?? iface.proto ?? '—');
                  const rightLabel =
                    !isWanIface || matchedClients > 0
                      ? `${matchedClients} ${matchedClients === 1 ? 'device' : 'devices'}`
                      : (iface.proto?.toUpperCase() ?? (iface.up ? 'Up' : 'Down'));

                  return (
                    <li key={iface.interface}>
                      <button
                        type="button"
                        className="dash-list-row dash-list-btn network-list-row"
                        onClick={() => onNavigate('network')}
                      >
                        <span
                          className={`dot dot-${iface.up ? 'ok' : 'bad'}`}
                        />
                        <div className="network-list-info">
                          <div className="dash-list-name">
                            {iface.interface.toUpperCase()}
                          </div>
                          <div className="mono dash-list-meta">{subLabel}</div>
                        </div>
                        <span className="dash-list-count">{rightLabel}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
