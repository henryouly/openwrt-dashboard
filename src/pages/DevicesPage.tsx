import { createMemo, createSignal, For, Show } from 'solid-js';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IconAccessPoint, IconRouter, IconWifi } from '../components/Icons';
import { UseRouterDataResult } from '../hooks/useRouterData';
import { ManagedApRuntime } from '../types/ubus';
import {
  formatBytes,
  formatLoad,
  formatUptime,
  frequencyToBand,
} from '../utils/format';

interface DevicesPageProps {
  data: UseRouterDataResult;
}

export function DevicesPage(props: DevicesPageProps) {
  const [addOpen, setAddOpen] = createSignal(false);
  const [name, setName] = createSignal('');
  const [url, setUrl] = createSignal('https://192.168.20.2/ubus');
  const [username, setUsername] = createSignal('root');
  const [password, setPassword] = createSignal('');
  const [useDevProxy, setUseDevProxy] = createSignal<boolean>(import.meta.env.DEV);
  const [addBusy, setAddBusy] = createSignal(false);
  const [addError, setAddError] = createSignal<string | null>(null);

  const [reconnectingAp, setReconnectingAp] =
    createSignal<ManagedApRuntime | null>(null);
  const [reconnectPassword, setReconnectPassword] = createSignal('');
  const [reconnectBusy, setReconnectBusy] = createSignal(false);
  const [reconnectError, setReconnectError] = createSignal<string | null>(null);

  const [rebootTarget, setRebootTarget] =
    createSignal<ManagedApRuntime | null>(null);

  const gatewayWifiClients = createMemo(() =>
    props.data.gatewayWifi.reduce((sum, r) => sum + r.stations.length, 0),
  );

  const handleAddSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    setAddBusy(true);
    setAddError(null);
    try {
      await props.data.addAp({
        name: name().trim() || 'Access Point',
        url: url(),
        username: username(),
        password: password(),
        useDevProxy: useDevProxy(),
      });
      setAddOpen(false);
      setName('');
      setPassword('');
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'Failed to connect to access point.',
      );
    } finally {
      setAddBusy(false);
    }
  };

  const handleReconnectSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const target = reconnectingAp();
    if (!target) return;
    setReconnectBusy(true);
    setReconnectError(null);
    try {
      await props.data.connectAp(target.config.id, reconnectPassword());
      setReconnectingAp(null);
      setReconnectPassword('');
    } catch (err) {
      setReconnectError(
        err instanceof Error ? err.message : 'Failed to sign in to AP.',
      );
    } finally {
      setReconnectBusy(false);
    }
  };

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Devices</h1>
          <p class="page-subtitle">
            Manage your gateway and OpenWRT access points over <code>/ubus</code>.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-primary"
          onClick={() => {
            setAddError(null);
            setAddOpen(true);
          }}
        >
          + Add Access Point
        </button>
      </div>

      {/* Gateway Card */}
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">
            <span class="card-title-icon">
              <IconRouter size={14} />
            </span>
            {props.data.board?.hostname ?? 'Gateway'}
            <span class="pill pill-accent">Gateway</span>
          </h3>
          <span class="pill pill-ok">Online</span>
        </div>
        <div class="card-body">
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
              <dt>Uptime</dt>
              <dd>
                {props.data.info ? formatUptime(props.data.info.uptime) : '—'}
              </dd>
            </div>
            <div>
              <dt>CPU Load</dt>
              <dd class="mono">
                {props.data.info ? formatLoad(props.data.info.load[0]) : '—'}
              </dd>
            </div>
            <div>
              <dt>WiFi Clients</dt>
              <dd>
                {gatewayWifiClients()} across {props.data.gatewayWifi.length}{' '}
                {props.data.gatewayWifi.length === 1 ? 'SSID' : 'SSIDs'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Secondary Access Points */}
      <div class="page-header" style={{ 'margin-top': '4px' }}>
        <h2 style={{ margin: '0', 'font-size': '16px', 'font-weight': '600' }}>
          Access Points ({props.data.aps.length})
        </h2>
      </div>

      <Show
        when={props.data.aps.length > 0}
        fallback={
          <section class="card">
            <div class="card-body" style={{ 'padding-top': '20px' }}>
              <p class="muted-text" style={{ margin: '0' }}>
                No secondary access points configured yet. Click{' '}
                <strong>+ Add Access Point</strong> to connect another OpenWRT
                dumb AP via <code>/ubus</code> so its radios and roamed Wi-Fi
                clients appear across Dashboard, Clients, WiFi, and Topology.
              </p>
            </div>
          </section>
        }
      >
        <div class="topo-grid">
          <For each={props.data.aps}>
            {(ap) => {
              const apClients = ap.wifi.reduce(
                (sum, r) => sum + r.stations.length,
                0,
              );
              const memTotal = ap.info?.memory.total ?? 0;
              const memAvail = ap.info
                ? ap.info.memory.available > 0
                  ? ap.info.memory.available
                  : ap.info.memory.free +
                    ap.info.memory.buffered +
                    ap.info.memory.cached
                : 0;
              const memPct =
                memTotal > 0
                  ? Math.round(((memTotal - memAvail) / memTotal) * 100)
                  : null;

              const statusTone =
                ap.status === 'online'
                  ? 'pill-ok'
                  : ap.status === 'connecting'
                    ? 'pill-warn'
                    : ap.status === 'error'
                      ? 'pill-bad'
                      : '';

              return (
                <section class="card">
                  <div class="card-header">
                    <div>
                      <h3 class="card-title">
                        <span class="card-title-icon">
                          <IconAccessPoint size={14} />
                        </span>
                        {ap.config.name}
                      </h3>
                      <div
                        class="mono muted-text"
                        style={{ 'font-size': '11.5px', 'margin-top': '3px' }}
                      >
                        {ap.config.url}
                        {ap.config.useDevProxy && import.meta.env.DEV
                          ? ' · dev proxy'
                          : ' · direct'}
                      </div>
                    </div>
                    <span class={`pill ${statusTone}`}>
                      {ap.status === 'online'
                        ? 'Online'
                        : ap.status === 'connecting'
                          ? 'Connecting…'
                          : ap.status === 'error'
                            ? 'Error'
                            : 'Disconnected'}
                    </span>
                  </div>

                  <div
                    class="card-body"
                    style={{
                      display: 'flex',
                      'flex-direction': 'column',
                      gap: '12px',
                    }}
                  >
                    <Show when={ap.error}>
                      <div class="banner banner-bad">{ap.error}</div>
                    </Show>

                    <dl class="spec-grid">
                      <div>
                        <dt>Model</dt>
                        <dd>{ap.board?.model ?? '—'}</dd>
                      </div>
                      <div>
                        <dt>Firmware</dt>
                        <dd>
                          {ap.board
                            ? `OpenWrt ${ap.board.release.version}`
                            : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt>Uptime</dt>
                        <dd>{ap.info ? formatUptime(ap.info.uptime) : '—'}</dd>
                      </div>
                      <div>
                        <dt>CPU / Memory</dt>
                        <dd class="mono">
                          {ap.info ? formatLoad(ap.info.load[0]) : '—'}
                          {memPct != null
                            ? ` · ${memPct}% of ${formatBytes(memTotal)}`
                            : ''}
                        </dd>
                      </div>
                    </dl>

                    <Show when={ap.wifi.length > 0}>
                      <div
                        style={{
                          display: 'flex',
                          'flex-direction': 'column',
                          gap: '6px',
                        }}
                      >
                        <div
                          class="muted-text"
                          style={{
                            'font-size': '11.5px',
                            'font-weight': '600',
                            display: 'flex',
                            'align-items': 'center',
                            gap: '5px',
                          }}
                        >
                          <IconWifi size={12} /> {apClients} WiFi{' '}
                          {apClients === 1 ? 'client' : 'clients'} on{' '}
                          {ap.wifi.length}{' '}
                          {ap.wifi.length === 1 ? 'radio' : 'radios'}
                        </div>
                        <For each={ap.wifi}>
                          {(radio) => (
                            <div class="topo-client-row">
                              <div>
                                <strong>{radio.info.ssid || radio.device}</strong>
                                <div
                                  class="muted-text"
                                  style={{ 'font-size': '11px' }}
                                >
                                  {frequencyToBand(radio.info.frequency)} &middot;
                                  Ch {radio.info.channel ?? '—'}
                                </div>
                              </div>
                              <span class="pill">
                                {radio.stations.length}{' '}
                                {radio.stations.length === 1 ? 'client' : 'clients'}
                              </span>
                            </div>
                          )}
                        </For>
                      </div>
                    </Show>

                    <div
                      style={{
                        display: 'flex',
                        'flex-wrap': 'wrap',
                        gap: '8px',
                        'padding-top': '4px',
                      }}
                    >
                      <Show
                        when={ap.status === 'online'}
                        fallback={
                          <button
                            type="button"
                            class="btn btn-primary btn-sm"
                            onClick={() => {
                              setReconnectError(null);
                              setReconnectPassword('');
                              setReconnectingAp(ap);
                            }}
                          >
                            Connect
                          </button>
                        }
                      >
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          onClick={() => void props.data.disconnectAp(ap.config.id)}
                        >
                          Disconnect
                        </button>
                        <button
                          type="button"
                          class="btn btn-danger btn-sm"
                          onClick={() => setRebootTarget(ap)}
                        >
                          Reboot
                        </button>
                      </Show>
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        onClick={() => void props.data.removeAp(ap.config.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </section>
              );
            }}
          </For>
        </div>
      </Show>

      {/* Add Access Point Modal */}
      <Show when={addOpen()}>
        <div
          class="dialog-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !addBusy()) setAddOpen(false);
          }}
        >
          <div
            class="dialog-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Add Access Point"
          >
            <h2>Add OpenWRT Access Point</h2>
            <p>
              Connect another OpenWRT dumb AP over <code>/ubus</code>. Non-secret
              AP details are saved in your browser; passwords are kept in memory
              only.
            </p>
            <form
              onSubmit={(e) => void handleAddSubmit(e)}
              style={{
                display: 'flex',
                'flex-direction': 'column',
                gap: '12px',
              }}
            >
              <Show when={addError()}>
                <div class="banner banner-bad">{addError()}</div>
              </Show>

              <label class="field">
                <span>AP Name</span>
                <input
                  class="input"
                  type="text"
                  placeholder="Office AP"
                  value={name()}
                  onInput={(e) => setName(e.currentTarget.value)}
                  required
                />
              </label>

              <label class="field">
                <span>AP URL</span>
                <input
                  class="input mono"
                  type="text"
                  placeholder="https://192.168.20.2/ubus"
                  value={url()}
                  onInput={(e) => setUrl(e.currentTarget.value)}
                  required
                />
              </label>

              <label class="field">
                <span>Username</span>
                <input
                  class="input"
                  type="text"
                  value={username()}
                  onInput={(e) => setUsername(e.currentTarget.value)}
                  required
                />
              </label>

              <label class="field">
                <span>Password</span>
                <input
                  class="input"
                  type="password"
                  value={password()}
                  onInput={(e) => setPassword(e.currentTarget.value)}
                />
              </label>

              <Show when={import.meta.env.DEV}>
                <label
                  style={{
                    display: 'flex',
                    'align-items': 'center',
                    gap: '8px',
                    'font-size': '12px',
                    color: 'var(--muted)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={useDevProxy()}
                    onChange={(e) => setUseDevProxy(e.currentTarget.checked)}
                  />
                  Proxy via Vite dev server (avoids CORS &amp; self-signed HTTPS
                  cert errors)
                </label>
              </Show>

              <div class="dialog-actions" style={{ 'margin-top': '6px' }}>
                <button
                  type="button"
                  class="btn btn-secondary"
                  disabled={addBusy()}
                  onClick={() => setAddOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  class="btn btn-primary"
                  disabled={addBusy()}
                >
                  {addBusy() ? 'Connecting…' : 'Connect & Save AP'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* Reconnect AP Modal */}
      <Show when={reconnectingAp()}>
        {(target) => (
          <div
            class="dialog-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget && !reconnectBusy()) {
                setReconnectingAp(null);
              }
            }}
          >
            <div
              class="dialog-panel"
              role="dialog"
              aria-modal="true"
              aria-label={`Connect to ${target().config.name}`}
            >
              <h2>Connect to {target().config.name}</h2>
              <p class="mono">{target().config.url}</p>
              <form
                onSubmit={(e) => void handleReconnectSubmit(e)}
                style={{
                  display: 'flex',
                  'flex-direction': 'column',
                  gap: '12px',
                }}
              >
                <Show when={reconnectError()}>
                  <div class="banner banner-bad">{reconnectError()}</div>
                </Show>

                <label class="field">
                  <span>Password ({target().config.username})</span>
                  <input
                    class="input"
                    type="password"
                    autofocus
                    value={reconnectPassword()}
                    onInput={(e) => setReconnectPassword(e.currentTarget.value)}
                  />
                </label>

                <div class="dialog-actions" style={{ 'margin-top': '6px' }}>
                  <button
                    type="button"
                    class="btn btn-secondary"
                    disabled={reconnectBusy()}
                    onClick={() => setReconnectingAp(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    class="btn btn-primary"
                    disabled={reconnectBusy()}
                  >
                    {reconnectBusy() ? 'Connecting…' : 'Sign In'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </Show>

      <ConfirmDialog
        open={rebootTarget() !== null}
        title={`Reboot ${rebootTarget()?.config.name ?? 'AP'}?`}
        description="Wi-Fi clients associated with this access point will briefly disconnect or roam while it restarts."
        confirmLabel="Reboot AP"
        danger
        onCancel={() => setRebootTarget(null)}
        onConfirm={() => {
          const target = rebootTarget();
          if (target) {
            void props.data.rebootAp(target.config.id);
          }
          setRebootTarget(null);
        }}
      />
    </div>
  );
}
