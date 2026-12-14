import { IconEthernet, IconGlobe, IconRouter, IconWifi } from '../components/Icons';
import { NavRoute } from '../components/Shell';
import { UseRouterDataResult } from '../hooks/useRouterData';
import { frequencyToBand } from '../utils/format';

interface TopologyPageProps {
  data: UseRouterDataResult;
  onNavigate: (route: NavRoute, clientFilter?: 'all' | 'wifi' | 'wired') => void;
}

export function TopologyPage({ data, onNavigate }: TopologyPageProps) {
  const { board, wan, wifi, clients } = data;
  const wiredClients = clients.filter((c) => c.connection === 'wired');

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Topology</h1>
          <p className="page-subtitle">
            Live path from your WAN uplink through {board?.hostname ?? 'gateway'} to wireless and wired devices.
          </p>
        </div>
      </div>

      {/* Upstream & Gateway summary row */}
      <div className="topo-grid">
        <section className="topo-group">
          <div className="topo-group-header">
            <span className="card-title">
              <IconGlobe size={16} /> Internet ({wan.name})
            </span>
            <span className={`pill ${wan.online ? 'pill-ok' : 'pill-bad'}`}>
              {wan.online ? 'Online' : 'Offline'}
            </span>
          </div>
          <dl className="spec-grid">
            <div>
              <dt>Public / WAN IP</dt>
              <dd className="mono">{wan.ip ?? '—'}</dd>
            </div>
            <div>
              <dt>Gateway</dt>
              <dd className="mono">{wan.gateway ?? '—'}</dd>
            </div>
            <div>
              <dt>Protocol</dt>
              <dd>{wan.proto?.toUpperCase() ?? '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="topo-group">
          <div className="topo-group-header">
            <span className="card-title">
              <IconRouter size={16} /> {board?.hostname ?? 'Gateway'}
            </span>
            <span className="pill pill-accent">Gateway</span>
          </div>
          <dl className="spec-grid">
            <div>
              <dt>Model</dt>
              <dd>{board?.model ?? '—'}</dd>
            </div>
            <div>
              <dt>Firmware</dt>
              <dd>{board ? `OpenWrt ${board.release.version}` : '—'}</dd>
            </div>
            <div>
              <dt>Total Clients</dt>
              <dd>{clients.length}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Downstream Branches */}
      <div className="topo-grid">
        {wifi.map((radio) => {
          const ssid = radio.info.ssid || radio.device;
          const radioClients = clients.filter(
            (c) =>
              c.connection === 'wifi' &&
              c.ssid === ssid &&
              (c.apId ?? '') === (radio.apId ?? ''),
          );
          return (
            <section
              key={`${radio.apId ?? 'gw'}-${radio.device}`}
              className="topo-group"
            >
              <div className="topo-group-header">
                <div>
                  <div className="card-title">
                    <IconWifi size={15} /> {ssid}
                    <span className="pill">{radio.apName ?? 'Gateway'}</span>
                  </div>
                  <div className="muted-text" style={{ fontSize: 11.5 }}>
                    {frequencyToBand(radio.info.frequency)} &middot; Ch{' '}
                    {radio.info.channel ?? '—'}
                  </div>
                </div>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => onNavigate('clients', 'wifi')}
                >
                  {radioClients.length} connected
                </button>
              </div>
              <div className="topo-client-list">
                {radioClients.length === 0 ? (
                  <span className="muted-text">No clients on this SSID</span>
                ) : (
                  radioClients.map((client) => (
                    <div key={client.mac} className="topo-client-row">
                      <div>
                        <strong>{client.name}</strong>
                        <div className="mono muted-text" style={{ fontSize: 11 }}>
                          {client.ip}
                        </div>
                      </div>
                      <span className="pill">
                        {client.signalDbm != null ? `${client.signalDbm} dBm` : 'WiFi'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          );
        })}

        <section className="topo-group">
          <div className="topo-group-header">
            <div>
              <div className="card-title">
                <IconEthernet size={15} /> Wired LAN
              </div>
              <div className="muted-text" style={{ fontSize: 11.5 }}>
                Ethernet ports &amp; bridge
              </div>
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('clients', 'wired')}
            >
              {wiredClients.length} connected
            </button>
          </div>
          <div className="topo-client-list">
            {wiredClients.length === 0 ? (
              <span className="muted-text">No wired clients detected</span>
            ) : (
              wiredClients.map((client) => (
                <div key={client.mac} className="topo-client-row">
                  <div>
                    <strong>{client.name}</strong>
                    <div className="mono muted-text" style={{ fontSize: 11 }}>
                      {client.ip}
                    </div>
                  </div>
                  <span className="pill">Ethernet</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
