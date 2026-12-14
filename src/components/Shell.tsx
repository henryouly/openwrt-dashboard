import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ConnectionState, WanSummary } from '../hooks/useRouterData';
import { ClientDevice, SystemBoardInfo, UbusMode } from '../types/ubus';
import { applyTheme, getSavedTheme, ThemePreference } from '../utils/theme';
import {
  IconAccessPoint,
  IconBell,
  IconClients,
  IconDashboard,
  IconEthernet,
  IconExternal,
  IconLog,
  IconLogout,
  IconSearch,
  IconSettings,
  IconTopology,
  IconWifi,
} from './Icons';

export type NavRoute =
  | 'dashboard'
  | 'topology'
  | 'devices'
  | 'clients'
  | 'wifi'
  | 'network'
  | 'logs'
  | 'settings';

interface ShellProps {
  route: NavRoute;
  onNavigate: (route: NavRoute, clientFilter?: 'all' | 'wifi' | 'wired') => void;
  mode: UbusMode;
  username: string;
  connectionState: ConnectionState;
  board: SystemBoardInfo | null;
  wan: WanSummary;
  clients: ClientDevice[];
  alertCount: number;
  pollIntervalMs: number;
  isPollingPaused: boolean;
  onPollIntervalChange: (ms: number) => void;
  onTogglePause: () => void;
  onSwitchMode: (mode: UbusMode) => void;
  onLogout: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavRoute;
  label: string;
  icon: typeof IconDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: IconDashboard },
  { id: 'topology', label: 'Topology', icon: IconTopology },
  { id: 'devices', label: 'Devices', icon: IconAccessPoint },
  { id: 'clients', label: 'Client Devices', icon: IconClients },
  { id: 'wifi', label: 'WiFi', icon: IconWifi },
  { id: 'network', label: 'Network & Ports', icon: IconEthernet },
  { id: 'logs', label: 'System Log', icon: IconLog },
  { id: 'settings', label: 'Settings', icon: IconSettings },
];

export function Shell({
  route,
  onNavigate,
  mode,
  username,
  connectionState,
  board,
  wan,
  clients,
  alertCount,
  pollIntervalMs,
  isPollingPaused,
  onPollIntervalChange,
  onTogglePause,
  onSwitchMode,
  onLogout,
  children,
}: ShellProps) {
  const [theme, setTheme] = useState<ThemePreference>(() => getSavedTheme());
  const [accountOpen, setAccountOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        setSearchOpen(false);
        setAccountOpen(false);
      }
    };
    const onClickOutside = (event: MouseEvent) => {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = NAV_ITEMS.filter(
      (item) => !q || item.label.toLowerCase().includes(q),
    );
    const matchedClients = clients
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.ip.toLowerCase().includes(q) ||
          c.mac.toLowerCase().includes(q),
      )
      .slice(0, 6);
    return { pages, matchedClients };
  }, [searchQuery, clients]);

  const internetTone =
    connectionState === 'rebooting'
      ? 'warn'
      : wan.online
        ? 'ok'
        : 'bad';
  const internetLabel =
    connectionState === 'rebooting'
      ? 'Rebooting'
      : wan.online
        ? 'Internet'
        : 'Offline';

  return (
    <div className="shell">
      <nav className="rail" aria-label="Main navigation">
        <button
          type="button"
          className="rail-brand"
          aria-label="Dashboard home"
          onClick={() => onNavigate('dashboard')}
        >
          <span className="brand-badge">N</span>
        </button>

        <div className="rail-links">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = route === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                className={`rail-link ${active ? 'active' : ''}`}
                onClick={() => onNavigate(id)}
              >
                <Icon size={18} />
                <span className="rail-tooltip">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="rail-spacer" />

        <div className="rail-footer">
          <a
            href="/cgi-bin/luci/"
            target="_blank"
            rel="noopener noreferrer"
            className="rail-link"
            aria-label="Open LuCI"
            title="Open LuCI (advanced settings)"
          >
            <IconExternal size={17} />
            <span className="rail-tooltip">Open LuCI</span>
          </a>
          <button
            type="button"
            className="rail-link"
            aria-label="Sign out"
            title={`Sign out ${username}`}
            onClick={onLogout}
          >
            <IconLogout size={17} />
            <span className="rail-tooltip">Sign Out</span>
          </button>
        </div>
      </nav>

      <div className="shell-main">
        <header className="topbar">
          <div className="topbar-identity">
            <span className="topbar-hostname">
              {board?.hostname ?? 'OpenWrt'}
            </span>
            {board && (
              <span className="topbar-meta">
                {board.model} &middot; OpenWrt {board.release.version}
              </span>
            )}
            <span className={`mode-badge mode-${mode}`}>
              {mode === 'mock' ? 'Mock' : 'Live'}
            </span>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="search-trigger"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(true);
              }}
            >
              <IconSearch size={14} />
              <span className="search-placeholder">Search</span>
              <kbd className="kbd">Ctrl K</kbd>
            </button>

            <span className="internet-pill" title={wan.ip ? `WAN ${wan.ip}` : 'WAN status'}>
              <span
                className={`dot dot-${internetTone} ${wan.online && connectionState === 'connected' ? 'pulse' : ''}`}
              />
              {internetLabel}
            </span>

            <button
              type="button"
              className="icon-btn"
              aria-label="System activity"
              title="System Log"
              onClick={() => onNavigate('logs')}
            >
              <IconBell size={17} />
              {alertCount > 0 && <span className="bell-dot" />}
            </button>

            <div className="account-menu" ref={accountRef}>
              <button
                type="button"
                className="avatar-btn"
                aria-label="Account and display settings"
                aria-expanded={accountOpen}
                onClick={() => setAccountOpen((prev) => !prev)}
              >
                {username.slice(0, 1).toUpperCase()}
              </button>

              {accountOpen && (
                <div className="popover">
                  <div className="popover-header">
                    Signed in as <strong>{username}</strong>
                    <span className="muted-text">
                      {mode === 'mock' ? 'Simulated router' : 'Live /ubus'}
                    </span>
                  </div>

                  <div className="popover-section">
                    <span className="popover-label">Theme</span>
                    <div className="segmented compact">
                      {(['system', 'light', 'dark'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          className={`seg-btn ${theme === opt ? 'active' : ''}`}
                          onClick={() => setTheme(opt)}
                        >
                          {opt[0].toUpperCase() + opt.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="popover-section">
                    <span className="popover-label">Polling</span>
                    <div className="popover-row">
                      <select
                        className="input compact-select"
                        aria-label="Polling interval"
                        value={pollIntervalMs}
                        onChange={(e) =>
                          onPollIntervalChange(Number(e.target.value))
                        }
                      >
                        <option value={2000}>Every 2s</option>
                        <option value={3000}>Every 3s</option>
                        <option value={5000}>Every 5s</option>
                        <option value={10000}>Every 10s</option>
                      </select>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={onTogglePause}
                      >
                        {isPollingPaused ? 'Resume' : 'Pause'}
                      </button>
                    </div>
                  </div>

                  <div className="popover-divider" />

                  <button
                    type="button"
                    className="popover-item"
                    onClick={() => {
                      setAccountOpen(false);
                      onSwitchMode(mode === 'mock' ? 'live' : 'mock');
                    }}
                  >
                    {mode === 'mock'
                      ? 'Switch to Live Router…'
                      : 'Switch to Mock Demo'}
                  </button>

                  <a
                    href="/cgi-bin/luci/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="popover-item"
                    onClick={() => setAccountOpen(false)}
                  >
                    <IconExternal size={14} /> Open LuCI
                  </a>

                  <button
                    type="button"
                    className="popover-item danger-text"
                    onClick={() => {
                      setAccountOpen(false);
                      onLogout();
                    }}
                  >
                    <IconLogout size={14} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="shell-content">{children}</main>
      </div>

      {searchOpen && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div className="search-modal" role="dialog" aria-label="Quick search">
            <div className="search-modal-input">
              <IconSearch size={16} />
              <input
                type="text"
                autoFocus
                placeholder="Jump to a page or search client devices…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <kbd className="kbd">Esc</kbd>
            </div>
            <div className="search-results">
              {searchResults.pages.length > 0 && (
                <div className="search-group">
                  <div className="search-group-title">Pages</div>
                  {searchResults.pages.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="search-item"
                      onClick={() => {
                        onNavigate(item.id);
                        setSearchOpen(false);
                      }}
                    >
                      <item.icon size={15} />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.matchedClients.length > 0 && (
                <div className="search-group">
                  <div className="search-group-title">Clients</div>
                  {searchResults.matchedClients.map((client) => (
                    <button
                      key={client.mac}
                      type="button"
                      className="search-item"
                      onClick={() => {
                        onNavigate('clients');
                        setSearchOpen(false);
                      }}
                    >
                      {client.connection === 'wifi' ? (
                        <IconWifi size={15} />
                      ) : (
                        <IconEthernet size={15} />
                      )}
                      <span>{client.name}</span>
                      <span className="search-item-meta mono">{client.ip}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
