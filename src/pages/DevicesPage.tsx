import { FormEvent, useState } from 'react';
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

export function DevicesPage({ data }: DevicesPageProps) {
  const {
    board,
    info,
    gatewayWifi,
    aps,
    addAp,
    connectAp,
    disconnectAp,
    removeAp,
    rebootAp,
  } = data;

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('https://192.168.20.2/ubus');
  const [username, setUsername] = useState('root');
  const [password, setPassword] = useState('');
  const [useDevProxy, setUseDevProxy] = useState<boolean>(import.meta.env.DEV);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [reconnectingAp, setReconnectingAp] = useState<ManagedApRuntime | null>(
    null,
  );
  const [reconnectPassword, setReconnectPassword] = useState('');
  const [reconnectBusy, setReconnectBusy] = useState(false);
  const [reconnectError, setReconnectError] = useState<string | null>(null);

  const [rebootTarget, setRebootTarget] = useState<ManagedApRuntime | null>(
    null,
  );

  const gatewayWifiClients = gatewayWifi.reduce(
    (sum, r) => sum + r.stations.length,
    0,
  );

  const handleAddSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setAddBusy(true);
    setAddError(null);
    try {
      await addAp({
        name: name.trim() || 'Access Point',
        url,
        username,
        password,
        useDevProxy,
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

  const handleReconnectSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!reconnectingAp) return;
    setReconnectBusy(true);
    setReconnectError(null);
    try {
      await connectAp(reconnectingAp.config.id, reconnectPassword);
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
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Devices</h1>
          <p className="page-subtitle">
            Manage your gateway and OpenWRT access points over <code>/ubus</code>.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setAddError(null);
            setAddOpen(true);
          }}
        >
          + Add Access Point
        </button>
      </div>

      {/* Gateway Card */}
      <section className="card">
        <div className="card-header">
          <h3 className="card-title">
            <span className="card-title-icon">
              <IconRouter size={14} />
            </span>
            {board?.hostname ?? 'Gateway'}
            <span className="pill pill-accent">Gateway</span>
          </h3>
          <span className="pill pill-ok">Online</span>
        </div>
        <div className="card-body">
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
              <dt>Uptime</dt>
              <dd>{info ? formatUptime(info.uptime) : '—'}</dd>
            </div>
            <div>
              <dt>CPU Load</dt>
              <dd className="mono">{info ? formatLoad(info.load[0]) : '—'}</dd>
            </div>
            <div>
              <dt>WiFi Clients</dt>
              <dd>
                {gatewayWifiClients} across {gatewayWifi.length}{' '}
                {gatewayWifi.length === 1 ? 'SSID' : 'SSIDs'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Secondary Access Points */}
      <div className="page-header" style={{ marginTop: 4 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
          Access Points ({aps.length})
        </h2>
      </div>

      {aps.length === 0 ? (
        <section className="card">
          <div className="card-body" style={{ paddingTop: 20 }}>
            <p className="muted-text" style={{ margin: 0 }}>
              No secondary access points configured yet. Click{' '}
              <strong>+ Add Access Point</strong> to connect another OpenWRT
              dumb AP via <code>/ubus</code> so its radios and roamed Wi-Fi
              clients appear across Dashboard, Clients, WiFi, and Topology.
            </p>
          </div>
        </section>
      ) : (
        <div className="topo-grid">
          {aps.map((ap) => {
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
              <section key={ap.config.id} className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">
                      <span className="card-title-icon">
                        <IconAccessPoint size={14} />
                      </span>
                      {ap.config.name}
                    </h3>
                    <div
                      className="mono muted-text"
                      style={{ fontSize: 11.5, marginTop: 3 }}
                    >
                      {ap.config.url}
                      {ap.config.useDevProxy && import.meta.env.DEV
                        ? ' · dev proxy'
                        : ' · direct'}
                    </div>
                  </div>
                  <span className={`pill ${statusTone}`}>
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
                  className="card-body"
                  style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
                >
                  {ap.error && (
                    <div className="banner banner-bad">{ap.error}</div>
                  )}

                  <dl className="spec-grid">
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
                      <dd className="mono">
                        {ap.info ? formatLoad(ap.info.load[0]) : '—'}
                        {memPct != null
                          ? ` · ${memPct}% of ${formatBytes(memTotal)}`
                          : ''}
                      </dd>
                    </div>
                  </dl>

                  {ap.wifi.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div
                        className="muted-text"
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <IconWifi size={12} /> {apClients} WiFi{' '}
                        {apClients === 1 ? 'client' : 'clients'} on{' '}
                        {ap.wifi.length}{' '}
                        {ap.wifi.length === 1 ? 'radio' : 'radios'}
                      </div>
                      {ap.wifi.map((radio) => (
                        <div
                          key={`${ap.config.id}-${radio.device}`}
                          className="topo-client-row"
                        >
                          <div>
                            <strong>{radio.info.ssid || radio.device}</strong>
                            <div
                              className="muted-text"
                              style={{ fontSize: 11 }}
                            >
                              {frequencyToBand(radio.info.frequency)} &middot;
                              Ch {radio.info.channel ?? '—'}
                            </div>
                          </div>
                          <span className="pill">
                            {radio.stations.length}{' '}
                            {radio.stations.length === 1 ? 'client' : 'clients'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      paddingTop: 4,
                    }}
                  >
                    {ap.status !== 'online' ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setReconnectError(null);
                          setReconnectPassword('');
                          setReconnectingAp(ap);
                        }}
                      >
                        Connect
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void disconnectAp(ap.config.id)}
                        >
                          Disconnect
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setRebootTarget(ap)}
                        >
                          Reboot
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void removeAp(ap.config.id)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Add Access Point Modal */}
      {addOpen && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !addBusy) setAddOpen(false);
          }}
        >
          <div
            className="dialog-panel"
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
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              {addError && <div className="banner banner-bad">{addError}</div>}

              <label className="field">
                <span>AP Name</span>
                <input
                  className="input"
                  type="text"
                  placeholder="Office AP"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>

              <label className="field">
                <span>AP URL</span>
                <input
                  className="input mono"
                  type="text"
                  placeholder="https://192.168.20.2/ubus"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                />
              </label>

              <label className="field">
                <span>Username</span>
                <input
                  className="input"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </label>

              <label className="field">
                <span>Password</span>
                <input
                  className="input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              {import.meta.env.DEV && (
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                    color: 'var(--muted)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={useDevProxy}
                    onChange={(e) => setUseDevProxy(e.target.checked)}
                  />
                  Proxy via Vite dev server (avoids CORS &amp; self-signed HTTPS
                  cert errors)
                </label>
              )}

              <div className="dialog-actions" style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={addBusy}
                  onClick={() => setAddOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={addBusy}
                >
                  {addBusy ? 'Connecting…' : 'Connect & Save AP'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reconnect AP Modal */}
      {reconnectingAp && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !reconnectBusy) {
              setReconnectingAp(null);
            }
          }}
        >
          <div
            className="dialog-panel"
            role="dialog"
            aria-modal="true"
            aria-label={`Connect to ${reconnectingAp.config.name}`}
          >
            <h2>Connect to {reconnectingAp.config.name}</h2>
            <p className="mono">{reconnectingAp.config.url}</p>
            <form
              onSubmit={(e) => void handleReconnectSubmit(e)}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              {reconnectError && (
                <div className="banner banner-bad">{reconnectError}</div>
              )}

              <label className="field">
                <span>Password ({reconnectingAp.config.username})</span>
                <input
                  className="input"
                  type="password"
                  autoFocus
                  value={reconnectPassword}
                  onChange={(e) => setReconnectPassword(e.target.value)}
                />
              </label>

              <div className="dialog-actions" style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={reconnectBusy}
                  onClick={() => setReconnectingAp(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={reconnectBusy}
                >
                  {reconnectBusy ? 'Connecting…' : 'Sign In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={rebootTarget !== null}
        title={`Reboot ${rebootTarget?.config.name ?? 'AP'}?`}
        description="Wi-Fi clients associated with this access point will briefly disconnect or roam while it restarts."
        confirmLabel="Reboot AP"
        danger
        onCancel={() => setRebootTarget(null)}
        onConfirm={() => {
          if (rebootTarget) {
            void rebootAp(rebootTarget.config.id);
          }
          setRebootTarget(null);
        }}
      />
    </div>
  );
}
