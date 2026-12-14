import { createSignal, For, Show } from 'solid-js';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { IconExternal, IconPower, IconRouter } from '../components/Icons';
import { UseRouterDataResult } from '../hooks/useRouterData';
import {
  formatBytes,
  formatLoad,
  formatLocalTime,
  formatPercent,
  formatUptime,
} from '../utils/format';

interface SettingsPageProps {
  data: UseRouterDataResult;
}

const LUCI_LINKS = [
  { href: '/cgi-bin/luci/admin/network/network', label: 'Interfaces & Devices' },
  { href: '/cgi-bin/luci/admin/network/wireless', label: 'Wireless Config' },
  { href: '/cgi-bin/luci/admin/network/firewall', label: 'Firewall & Rules' },
  { href: '/cgi-bin/luci/admin/system/flash', label: 'Backup & Firmware' },
  { href: '/cgi-bin/luci/', label: 'Full LuCI Admin' },
];

export function SettingsPage(props: SettingsPageProps) {
  const [confirmRebootOpen, setConfirmRebootOpen] = createSignal(false);

  const memTotal = () => props.data.info?.memory.total ?? 0;
  const memAvailable = () => {
    const info = props.data.info;
    if (!info) return 0;
    return info.memory.available > 0
      ? info.memory.available
      : info.memory.free + info.memory.buffered + info.memory.cached;
  };
  const memUsed = () => Math.max(0, memTotal() - memAvailable());

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Settings &amp; System</h1>
          <p class="page-subtitle">
            Hardware details, telemetry breakdown, router power controls, and LuCI shortcuts.
          </p>
        </div>
      </div>

      <div class="settings-layout">
        <aside class="settings-nav" aria-label="Settings sections">
          <div class="settings-nav-heading">Router</div>
          <div class="settings-nav-item active">System Overview</div>

          <div class="settings-nav-heading">Advanced (LuCI)</div>
          <For each={LUCI_LINKS}>
            {(link) => (
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                class="settings-nav-item muted-text"
              >
                <span>{link.label}</span>
                <IconExternal size={13} />
              </a>
            )}
          </For>
        </aside>

        <div style={{ display: 'flex', 'flex-direction': 'column', gap: '16px' }}>
          <section class="card">
            <div class="card-header">
              <h3 class="card-title">
                <span class="card-title-icon">
                  <IconRouter size={14} />
                </span>
                System Hardware &amp; Firmware
              </h3>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                onClick={() => void props.data.refreshNow()}
              >
                Refresh Now
              </button>
            </div>
            <div class="card-body">
              <dl class="spec-grid">
                <div>
                  <dt>Hostname</dt>
                  <dd>{props.data.board?.hostname ?? '—'}</dd>
                </div>
                <div>
                  <dt>Model</dt>
                  <dd>{props.data.board?.model ?? '—'}</dd>
                </div>
                <div>
                  <dt>Firmware</dt>
                  <dd>{props.data.board?.release.description ?? '—'}</dd>
                </div>
                <div>
                  <dt>Kernel</dt>
                  <dd>{props.data.board?.kernel ?? '—'}</dd>
                </div>
                <div>
                  <dt>Target</dt>
                  <dd class="mono">{props.data.board?.release.target ?? '—'}</dd>
                </div>
                <div>
                  <dt>Architecture</dt>
                  <dd>{props.data.board?.system ?? '—'}</dd>
                </div>
                <div>
                  <dt>Router Time</dt>
                  <dd>
                    {props.data.info
                      ? formatLocalTime(props.data.info.localtime)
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
                  <dt>Connection</dt>
                  <dd class="mono">
                    {props.data.mode === 'mock'
                      ? 'Mock Simulator'
                      : props.data.endpoint}
                  </dd>
                </div>
                <div>
                  <dt>Last Polled</dt>
                  <dd>
                    {props.data.lastUpdatedAt
                      ? new Date(props.data.lastUpdatedAt).toLocaleTimeString()
                      : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h3 class="card-title">Resources &amp; Storage</h3>
            </div>
            <div class="card-body">
              <dl class="spec-grid">
                <div>
                  <dt>CPU Usage</dt>
                  <dd>
                    {props.data.cpuStatSupported
                      ? formatPercent(props.data.cpuPercent)
                      : 'N/A (/proc/stat ACL)'}
                  </dd>
                </div>
                <div>
                  <dt>Load Average (1 / 5 / 15m)</dt>
                  <dd class="mono">
                    {props.data.info
                      ? `${formatLoad(props.data.info.load[0])} / ${formatLoad(props.data.info.load[1])} / ${formatLoad(props.data.info.load[2])}`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Memory Used</dt>
                  <dd>
                    {formatBytes(memUsed())} / {formatBytes(memTotal())}
                  </dd>
                </div>
                <div>
                  <dt>Memory Available / Cached</dt>
                  <dd>
                    {formatBytes(memAvailable())} /{' '}
                    {formatBytes(props.data.info?.memory.cached ?? 0)}
                  </dd>
                </div>
                <Show when={props.data.info?.root}>
                  {(root) => (
                    <div>
                      <dt>Root Storage (/)</dt>
                      <dd>
                        {formatBytes(root().used)} / {formatBytes(root().total)}{' '}
                        ({formatBytes(root().free)} free)
                      </dd>
                    </div>
                  )}
                </Show>
                <Show when={props.data.info?.tmp}>
                  {(tmp) => (
                    <div>
                      <dt>Temp (/tmp)</dt>
                      <dd>
                        {formatBytes(tmp().used)} / {formatBytes(tmp().total)}
                      </dd>
                    </div>
                  )}
                </Show>
              </dl>
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h3 class="card-title">
                <span class="card-title-icon">
                  <IconPower size={14} />
                </span>
                Power &amp; Maintenance
              </h3>
            </div>
            <div
              class="card-body"
              style={{
                display: 'flex',
                'flex-wrap': 'wrap',
                'align-items': 'center',
                'justify-content': 'space-between',
                gap: '12px',
              }}
            >
              <div>
                <strong>Reboot Router</strong>
                <div class="muted-text">
                  Gracefully restart {props.data.board?.hostname ?? 'your router'}. Active
                  connections will drop briefly while it comes back online.
                </div>
              </div>
              <button
                type="button"
                class="btn btn-danger"
                disabled={props.data.connectionState === 'rebooting'}
                onClick={() => setConfirmRebootOpen(true)}
              >
                {props.data.connectionState === 'rebooting'
                  ? 'Rebooting…'
                  : 'Reboot Router'}
              </button>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRebootOpen()}
        title={`Reboot ${props.data.board?.hostname ?? 'router'}?`}
        description="Rebooting will temporarily interrupt all wired and Wi-Fi connections until OpenWRT finishes starting up."
        confirmLabel="Reboot Now"
        danger
        onCancel={() => setConfirmRebootOpen(false)}
        onConfirm={() => {
          setConfirmRebootOpen(false);
          void props.data.triggerReboot();
        }}
      />
    </div>
  );
}
