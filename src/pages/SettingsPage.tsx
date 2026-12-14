import { useState } from 'react';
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

export function SettingsPage({ data }: SettingsPageProps) {
  const {
    board,
    info,
    cpuPercent,
    cpuStatSupported,
    connectionState,
    endpoint,
    mode,
    lastUpdatedAt,
    triggerReboot,
    refreshNow,
  } = data;

  const [confirmRebootOpen, setConfirmRebootOpen] = useState(false);

  const memTotal = info?.memory.total ?? 0;
  const memAvailable = info
    ? info.memory.available > 0
      ? info.memory.available
      : info.memory.free + info.memory.buffered + info.memory.cached
    : 0;
  const memUsed = Math.max(0, memTotal - memAvailable);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings &amp; System</h1>
          <p className="page-subtitle">
            Hardware details, telemetry breakdown, router power controls, and LuCI shortcuts.
          </p>
        </div>
      </div>

      <div className="settings-layout">
        <aside className="settings-nav" aria-label="Settings sections">
          <div className="settings-nav-heading">Router</div>
          <div className="settings-nav-item active">System Overview</div>

          <div className="settings-nav-heading">Advanced (LuCI)</div>
          {LUCI_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="settings-nav-item muted-text"
            >
              <span>{link.label}</span>
              <IconExternal size={13} />
            </a>
          ))}
        </aside>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card">
            <div className="card-header">
              <h3 className="card-title">
                <span className="card-title-icon">
                  <IconRouter size={14} />
                </span>
                System Hardware &amp; Firmware
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void refreshNow()}
              >
                Refresh Now
              </button>
            </div>
            <div className="card-body">
              <dl className="spec-grid">
                <div>
                  <dt>Hostname</dt>
                  <dd>{board?.hostname ?? '—'}</dd>
                </div>
                <div>
                  <dt>Model</dt>
                  <dd>{board?.model ?? '—'}</dd>
                </div>
                <div>
                  <dt>Firmware</dt>
                  <dd>{board?.release.description ?? '—'}</dd>
                </div>
                <div>
                  <dt>Kernel</dt>
                  <dd>{board?.kernel ?? '—'}</dd>
                </div>
                <div>
                  <dt>Target</dt>
                  <dd className="mono">{board?.release.target ?? '—'}</dd>
                </div>
                <div>
                  <dt>Architecture</dt>
                  <dd>{board?.system ?? '—'}</dd>
                </div>
                <div>
                  <dt>Router Time</dt>
                  <dd>{info ? formatLocalTime(info.localtime) : '—'}</dd>
                </div>
                <div>
                  <dt>Uptime</dt>
                  <dd>{info ? formatUptime(info.uptime) : '—'}</dd>
                </div>
                <div>
                  <dt>Connection</dt>
                  <dd className="mono">
                    {mode === 'mock' ? 'Mock Simulator' : endpoint}
                  </dd>
                </div>
                <div>
                  <dt>Last Polled</dt>
                  <dd>
                    {lastUpdatedAt
                      ? new Date(lastUpdatedAt).toLocaleTimeString()
                      : '—'}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h3 className="card-title">Resources &amp; Storage</h3>
            </div>
            <div className="card-body">
              <dl className="spec-grid">
                <div>
                  <dt>CPU Usage</dt>
                  <dd>{cpuStatSupported ? formatPercent(cpuPercent) : 'N/A (/proc/stat ACL)'}</dd>
                </div>
                <div>
                  <dt>Load Average (1 / 5 / 15m)</dt>
                  <dd className="mono">
                    {info
                      ? `${formatLoad(info.load[0])} / ${formatLoad(info.load[1])} / ${formatLoad(info.load[2])}`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Memory Used</dt>
                  <dd>
                    {formatBytes(memUsed)} / {formatBytes(memTotal)}
                  </dd>
                </div>
                <div>
                  <dt>Memory Available / Cached</dt>
                  <dd>
                    {formatBytes(memAvailable)} /{' '}
                    {formatBytes(info?.memory.cached ?? 0)}
                  </dd>
                </div>
                {info?.root && (
                  <div>
                    <dt>Root Storage (/)</dt>
                    <dd>
                      {formatBytes(info.root.used)} / {formatBytes(info.root.total)}{' '}
                      ({formatBytes(info.root.free)} free)
                    </dd>
                  </div>
                )}
                {info?.tmp && (
                  <div>
                    <dt>Temp (/tmp)</dt>
                    <dd>
                      {formatBytes(info.tmp.used)} / {formatBytes(info.tmp.total)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h3 className="card-title">
                <span className="card-title-icon">
                  <IconPower size={14} />
                </span>
                Power &amp; Maintenance
              </h3>
            </div>
            <div
              className="card-body"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <strong>Reboot Router</strong>
                <div className="muted-text">
                  Gracefully restart {board?.hostname ?? 'your router'}. Active
                  connections will drop briefly while it comes back online.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-danger"
                disabled={connectionState === 'rebooting'}
                onClick={() => setConfirmRebootOpen(true)}
              >
                {connectionState === 'rebooting' ? 'Rebooting…' : 'Reboot Router'}
              </button>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRebootOpen}
        title={`Reboot ${board?.hostname ?? 'router'}?`}
        description="Rebooting will temporarily interrupt all wired and Wi-Fi connections until OpenWRT finishes starting up."
        confirmLabel="Reboot Now"
        danger
        onCancel={() => setConfirmRebootOpen(false)}
        onConfirm={() => {
          setConfirmRebootOpen(false);
          void triggerReboot();
        }}
      />
    </div>
  );
}
