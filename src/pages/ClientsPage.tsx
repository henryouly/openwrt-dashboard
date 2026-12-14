import { createMemo, createSignal, For, Show } from 'solid-js';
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

export function ClientsPage(props: ClientsPageProps) {
  const [query, setQuery] = createSignal('');

  const wifiCount = createMemo(
    () => props.clients.filter((c) => c.connection === 'wifi').length,
  );
  const wiredCount = createMemo(
    () => props.clients.filter((c) => c.connection === 'wired').length,
  );

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const activeFilter = props.filter;
    return props.clients.filter((client) => {
      if (activeFilter !== 'all' && client.connection !== activeFilter) return false;
      if (!q) return true;
      return (
        client.name.toLowerCase().includes(q) ||
        client.ip.toLowerCase().includes(q) ||
        client.mac.toLowerCase().includes(q) ||
        (client.ssid?.toLowerCase().includes(q) ?? false) ||
        (client.apName?.toLowerCase().includes(q) ?? false)
      );
    });
  });

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Client Devices</h1>
          <p class="page-subtitle">
            {props.clients.length} total &middot; {wifiCount()} WiFi &middot; {wiredCount()} wired
          </p>
        </div>
      </div>

      <div class="toolbar">
        <div class="segmented" role="tablist" aria-label="Filter clients">
          <button
            type="button"
            class={`seg-btn ${props.filter === 'all' ? 'active' : ''}`}
            onClick={() => props.onFilterChange('all')}
          >
            All ({props.clients.length})
          </button>
          <button
            type="button"
            class={`seg-btn ${props.filter === 'wifi' ? 'active' : ''}`}
            onClick={() => props.onFilterChange('wifi')}
          >
            WiFi ({wifiCount()})
          </button>
          <button
            type="button"
            class={`seg-btn ${props.filter === 'wired' ? 'active' : ''}`}
            onClick={() => props.onFilterChange('wired')}
          >
            Wired ({wiredCount()})
          </button>
        </div>

        <input
          class="input toolbar-search"
          type="search"
          placeholder="Filter by hostname, IP, MAC, or SSID…"
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
      </div>

      <section class="card">
        <div class="table-wrap">
          <table class="table">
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
              <Show
                when={filtered().length > 0}
                fallback={
                  <tr>
                    <td colSpan={6} class="muted-text">
                      No matching client devices.
                    </td>
                  </tr>
                }
              >
                <For each={filtered()}>
                  {(client) => (
                    <tr>
                      <td>
                        <strong>{client.name}</strong>
                      </td>
                      <td class="mono">{client.ip}</td>
                      <td class="mono muted-text">{client.mac}</td>
                      <td>
                        <span
                          class={`pill ${client.connection === 'wifi' ? 'pill-accent' : ''}`}
                        >
                          <Show
                            when={client.connection === 'wifi'}
                            fallback={<IconEthernet size={12} />}
                          >
                            <IconWifi size={12} />
                          </Show>
                          {client.connection === 'wifi'
                            ? `${client.ssid ?? 'WiFi'} · ${client.band ?? ''}${client.apName ? ` · ${client.apName}` : ''}`
                            : 'Wired'}
                        </span>
                      </td>
                      <td>
                        <Show
                          when={client.signalDbm != null}
                          fallback={<span class="muted-text">Ethernet</span>}
                        >
                          <span class={`pill ${signalTone(client.signalDbm)}`}>
                            {client.signalDbm} dBm
                            {client.txRateMbps ? ` · ${client.txRateMbps} Mbps` : ''}
                          </span>
                        </Show>
                      </td>
                      <td class="muted-text">
                        {client.leaseExpires != null
                          ? formatUptime(client.leaseExpires)
                          : '—'}
                      </td>
                    </tr>
                  )}
                </For>
              </Show>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
