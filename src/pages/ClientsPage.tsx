import { useMemo, useState } from 'react';
import { IconEthernet, IconWifi } from '../components/Icons';
import { ClientDevice } from '../types/ubus';
import { formatUptime } from '../utils/format';

interface ClientsPageProps {
  clients: ClientDevice[];
  filter: 'all' | 'wifi' | 'wired';
  onFilterChange: (next: 'all' | 'wifi' | 'wired') => void;
}

function signalTone(dbm?: number): string {
  if (dbm == null) return '';
  if (dbm >= -60) return 'pill-ok';
  if (dbm >= -72) return 'pill-warn';
  return 'pill-bad';
}

export function ClientsPage({
  clients,
  filter,
  onFilterChange,
}: ClientsPageProps) {
  const [query, setQuery] = useState('');

  const wifiCount = clients.filter((c) => c.connection === 'wifi').length;
  const wiredCount = clients.filter((c) => c.connection === 'wired').length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((client) => {
      if (filter !== 'all' && client.connection !== filter) return false;
      if (!q) return true;
      return (
        client.name.toLowerCase().includes(q) ||
        client.ip.toLowerCase().includes(q) ||
        client.mac.toLowerCase().includes(q) ||
        (client.ssid?.toLowerCase().includes(q) ?? false) ||
        (client.apName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [clients, filter, query]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Client Devices</h1>
          <p className="page-subtitle">
            {clients.length} total &middot; {wifiCount} WiFi &middot; {wiredCount} wired
          </p>
        </div>
      </div>

      <div className="toolbar">
        <div className="segmented" role="tablist" aria-label="Filter clients">
          <button
            type="button"
            className={`seg-btn ${filter === 'all' ? 'active' : ''}`}
            onClick={() => onFilterChange('all')}
          >
            All ({clients.length})
          </button>
          <button
            type="button"
            className={`seg-btn ${filter === 'wifi' ? 'active' : ''}`}
            onClick={() => onFilterChange('wifi')}
          >
            WiFi ({wifiCount})
          </button>
          <button
            type="button"
            className={`seg-btn ${filter === 'wired' ? 'active' : ''}`}
            onClick={() => onFilterChange('wired')}
          >
            Wired ({wiredCount})
          </button>
        </div>

        <input
          className="input toolbar-search"
          type="search"
          placeholder="Filter by hostname, IP, MAC, or SSID…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <section className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Device</th>
                <th>IP Address</th>
                <th>MAC Address</th>
                <th>Connection</th>
                <th>Signal / Link</th>
                <th>DHCP Lease</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted-text">
                    No matching client devices.
                  </td>
                </tr>
              ) : (
                filtered.map((client) => (
                  <tr key={client.mac}>
                    <td>
                      <strong>{client.name}</strong>
                    </td>
                    <td className="mono">{client.ip}</td>
                    <td className="mono muted-text">{client.mac}</td>
                    <td>
                      <span
                        className={`pill ${client.connection === 'wifi' ? 'pill-accent' : ''}`}
                      >
                        {client.connection === 'wifi' ? (
                          <IconWifi size={12} />
                        ) : (
                          <IconEthernet size={12} />
                        )}
                        {client.connection === 'wifi'
                          ? `${client.ssid ?? 'WiFi'} · ${client.band ?? ''}${client.apName ? ` · ${client.apName}` : ''}`
                          : 'Wired'}
                      </span>
                    </td>
                    <td>
                      {client.signalDbm != null ? (
                        <span className={`pill ${signalTone(client.signalDbm)}`}>
                          {client.signalDbm} dBm
                          {client.txRateMbps ? ` · ${client.txRateMbps} Mbps` : ''}
                        </span>
                      ) : (
                        <span className="muted-text">Ethernet</span>
                      )}
                    </td>
                    <td className="muted-text">
                      {client.leaseExpires != null
                        ? formatUptime(client.leaseExpires)
                        : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
