import { createMemo, For, Show } from 'solid-js';
import { IconEthernet, IconGlobe, IconRouter, IconWifi } from '../components/Icons';
import { NavRoute } from '../components/Shell';
import { UseRouterDataResult } from '../hooks/useRouterData';
import { frequencyToBand } from '../utils/format';

interface TopologyPageProps {
  data: UseRouterDataResult;
  onNavigate: (route: NavRoute, clientFilter?: 'all' | 'wifi' | 'wired') => void;
}

export function TopologyPage(props: TopologyPageProps) {
  const wiredClients = createMemo(() =>
    props.data.clients.filter((c) => c.connection === 'wired'),
  );

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Topology</h1>
          <p class="page-subtitle">
            Live path from your WAN uplink through {props.data.board?.hostname ?? 'gateway'} to wireless and wired devices.
          </p>
        </div>
      </div>

      {/* Upstream & Gateway summary row */}
      <div class="topo-grid">
        <section class="topo-group">
          <div class="topo-group-header">
            <span class="card-title">
              <IconGlobe size={16} /> Internet ({props.data.wan.name})
            </span>
            <span class={`pill ${props.data.wan.online ? 'pill-ok' : 'pill-bad'}`}>
              {props.data.wan.online ? 'Online' : 'Offline'}
            </span>
          </div>
          <dl class="spec-grid">
            <div>
              <dt>Public / WAN IP</dt>
              <dd class="mono">{props.data.wan.ip ?? '—'}</dd>
            </div>
            <div>
              <dt>Gateway</dt>
              <dd class="mono">{props.data.wan.gateway ?? '—'}</dd>
            </div>
            <div>
              <dt>Protocol</dt>
              <dd>{props.data.wan.proto?.toUpperCase() ?? '—'}</dd>
            </div>
          </dl>
        </section>

        <section class="topo-group">
          <div class="topo-group-header">
            <span class="card-title">
              <IconRouter size={16} /> {props.data.board?.hostname ?? 'Gateway'}
            </span>
            <span class="pill pill-accent">Gateway</span>
          </div>
          <dl class="spec-grid">
            <div>
              <dt>Model</dt>
              <dd>{props.data.board?.model ?? '—'}</dd>
            </div>
            <div>
              <dt>Firmware</dt>
              <dd>
                {props.data.board
                  ? `OpenWrt ${props.data.board.release.version}`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt>Total Clients</dt>
              <dd>{props.data.clients.length}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Downstream Branches */}
      <div class="topo-grid">
        <For each={props.data.wifi}>
          {(radio) => {
            const ssid = radio.info.ssid || radio.device;
            const radioClients = createMemo(() =>
              props.data.clients.filter(
                (c) =>
                  c.connection === 'wifi' &&
                  c.ssid === ssid &&
                  (c.apId ?? '') === (radio.apId ?? ''),
              ),
            );
            return (
              <section class="topo-group">
                <div class="topo-group-header">
                  <div>
                    <div class="card-title">
                      <IconWifi size={15} /> {ssid}
                      <span class="pill">{radio.apName ?? 'Gateway'}</span>
                    </div>
                    <div class="muted-text" style={{ 'font-size': '11.5px' }}>
                      {frequencyToBand(radio.info.frequency)} &middot; Ch{' '}
                      {radio.info.channel ?? '—'}
                    </div>
                  </div>
                  <button
                    type="button"
                    class="link-btn"
                    onClick={() => props.onNavigate('clients', 'wifi')}
                  >
                    {radioClients().length} connected
                  </button>
                </div>
                <div class="topo-client-list">
                  <Show
                    when={radioClients().length > 0}
                    fallback={
                      <span class="muted-text">No clients on this SSID</span>
                    }
                  >
                    <For each={radioClients()}>
                      {(client) => (
                        <div class="topo-client-row">
                          <div>
                            <strong>{client.name}</strong>
                            <div
                              class="mono muted-text"
                              style={{ 'font-size': '11px' }}
                            >
                              {client.ip}
                            </div>
                          </div>
                          <span class="pill">
                            {client.signalDbm != null
                              ? `${client.signalDbm} dBm`
                              : 'WiFi'}
                          </span>
                        </div>
                      )}
                    </For>
                  </Show>
                </div>
              </section>
            );
          }}
        </For>

        <section class="topo-group">
          <div class="topo-group-header">
            <div>
              <div class="card-title">
                <IconEthernet size={15} /> Wired LAN
              </div>
              <div class="muted-text" style={{ 'font-size': '11.5px' }}>
                Ethernet ports &amp; bridge
              </div>
            </div>
            <button
              type="button"
              class="link-btn"
              onClick={() => props.onNavigate('clients', 'wired')}
            >
              {wiredClients().length} connected
            </button>
          </div>
          <div class="topo-client-list">
            <Show
              when={wiredClients().length > 0}
              fallback={
                <span class="muted-text">No wired clients detected</span>
              }
            >
              <For each={wiredClients()}>
                {(client) => (
                  <div class="topo-client-row">
                    <div>
                      <strong>{client.name}</strong>
                      <div class="mono muted-text" style={{ 'font-size': '11px' }}>
                        {client.ip}
                      </div>
                    </div>
                    <span class="pill">Ethernet</span>
                  </div>
                )}
              </For>
            </Show>
          </div>
        </section>
      </div>
    </div>
  );
}
