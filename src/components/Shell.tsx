import {
  createEffect,
  createMemo,
  createSignal,
  For,
  JSX,
  onCleanup,
  onMount,
  Show,
} from 'solid-js';
import { Dynamic } from 'solid-js/web';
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
  children: JSX.Element;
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

const THEME_OPTIONS: readonly ThemePreference[] = ['system', 'light', 'dark'];

export function Shell(props: ShellProps) {
  const [theme, setTheme] = createSignal<ThemePreference>(getSavedTheme());
  const [accountOpen, setAccountOpen] = createSignal(false);
  const [searchOpen, setSearchOpen] = createSignal(false);
  const [searchQuery, setSearchQuery] = createSignal('');
  let accountRef: HTMLDivElement | undefined;

  createEffect(() => {
    applyTheme(theme());
  });

  onMount(() => {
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
      if (accountRef && !accountRef.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    onCleanup(() => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    });
  });

  const searchResults = createMemo(() => {
    const q = searchQuery().trim().toLowerCase();
    const pages = NAV_ITEMS.filter(
      (item) => !q || item.label.toLowerCase().includes(q),
    );
    const matchedClients = props.clients
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.ip.toLowerCase().includes(q) ||
          c.mac.toLowerCase().includes(q),
      )
      .slice(0, 6);
    return { pages, matchedClients };
  });

  const internetTone = () =>
    props.connectionState === 'rebooting'
      ? 'warn'
      : props.wan.online
        ? 'ok'
        : 'bad';

  const internetLabel = () =>
    props.connectionState === 'rebooting'
      ? 'Rebooting'
      : props.wan.online
        ? 'Internet'
        : 'Offline';

  return (
    <div class="shell">
      <nav class="rail" aria-label="Main navigation">
        <button
          type="button"
          class="rail-brand"
          aria-label="Dashboard home"
          onClick={() => props.onNavigate('dashboard')}
        >
          <span class="brand-badge">N</span>
        </button>

        <div class="rail-links">
          <For each={NAV_ITEMS}>
            {(item) => {
              const active = () => props.route === item.id;
              return (
                <button
                  type="button"
                  aria-label={item.label}
                  aria-current={active() ? 'page' : undefined}
                  class={`rail-link ${active() ? 'active' : ''}`}
                  onClick={() => props.onNavigate(item.id)}
                >
                  <Dynamic component={item.icon} size={18} />
                  <span class="rail-tooltip">{item.label}</span>
                </button>
              );
            }}
          </For>
        </div>

        <div class="rail-spacer" />

        <div class="rail-footer">
          <a
            href="/cgi-bin/luci/"
            target="_blank"
            rel="noopener noreferrer"
            class="rail-link"
            aria-label="Open LuCI"
            title="Open LuCI (advanced settings)"
          >
            <IconExternal size={17} />
            <span class="rail-tooltip">Open LuCI</span>
          </a>
          <button
            type="button"
            class="rail-link"
            aria-label="Sign out"
            title={`Sign out ${props.username}`}
            onClick={() => props.onLogout()}
          >
            <IconLogout size={17} />
            <span class="rail-tooltip">Sign Out</span>
          </button>
        </div>
      </nav>

      <div class="shell-main">
        <header class="topbar">
          <div class="topbar-identity">
            <span class="topbar-hostname">
              {props.board?.hostname ?? 'OpenWrt'}
            </span>
            <Show when={props.board}>
              {(board) => (
                <span class="topbar-meta">
                  {board().model} &middot; OpenWrt {board().release.version}
                </span>
              )}
            </Show>
            <span class={`mode-badge mode-${props.mode}`}>
              {props.mode === 'mock' ? 'Mock' : 'Live'}
            </span>
          </div>

          <div class="topbar-right">
            <button
              type="button"
              class="search-trigger"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(true);
              }}
            >
              <IconSearch size={14} />
              <span class="search-placeholder">Search</span>
              <kbd class="kbd">Ctrl K</kbd>
            </button>

            <span
              class="internet-pill"
              title={props.wan.ip ? `WAN ${props.wan.ip}` : 'WAN status'}
            >
              <span
                class={`dot dot-${internetTone()} ${props.wan.online && props.connectionState === 'connected' ? 'pulse' : ''}`}
              />
              {internetLabel()}
            </span>

            <button
              type="button"
              class="icon-btn"
              aria-label="System activity"
              title="System Log"
              onClick={() => props.onNavigate('logs')}
            >
              <IconBell size={17} />
              <Show when={props.alertCount > 0}>
                <span class="bell-dot" />
              </Show>
            </button>

            <div class="account-menu" ref={accountRef}>
              <button
                type="button"
                class="avatar-btn"
                aria-label="Account and display settings"
                aria-expanded={accountOpen()}
                onClick={() => setAccountOpen((prev) => !prev)}
              >
                {props.username.slice(0, 1).toUpperCase()}
              </button>

              <Show when={accountOpen()}>
                <div class="popover">
                  <div class="popover-header">
                    Signed in as <strong>{props.username}</strong>
                    <span class="muted-text">
                      {props.mode === 'mock' ? 'Simulated router' : 'Live /ubus'}
                    </span>
                  </div>

                  <div class="popover-section">
                    <span class="popover-label">Theme</span>
                    <div class="segmented compact">
                      <For each={THEME_OPTIONS}>
                        {(opt) => (
                          <button
                            type="button"
                            class={`seg-btn ${theme() === opt ? 'active' : ''}`}
                            onClick={() => setTheme(opt)}
                          >
                            {opt[0].toUpperCase() + opt.slice(1)}
                          </button>
                        )}
                      </For>
                    </div>
                  </div>

                  <div class="popover-section">
                    <span class="popover-label">Polling</span>
                    <div class="popover-row">
                      <select
                        class="input compact-select"
                        aria-label="Polling interval"
                        value={props.pollIntervalMs}
                        onChange={(e) =>
                          props.onPollIntervalChange(Number(e.currentTarget.value))
                        }
                      >
                        <option value={2000}>Every 2s</option>
                        <option value={3000}>Every 3s</option>
                        <option value={5000}>Every 5s</option>
                        <option value={10000}>Every 10s</option>
                      </select>
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        onClick={() => props.onTogglePause()}
                      >
                        {props.isPollingPaused ? 'Resume' : 'Pause'}
                      </button>
                    </div>
                  </div>

                  <div class="popover-divider" />

                  <button
                    type="button"
                    class="popover-item"
                    onClick={() => {
                      setAccountOpen(false);
                      props.onSwitchMode(props.mode === 'mock' ? 'live' : 'mock');
                    }}
                  >
                    {props.mode === 'mock'
                      ? 'Switch to Live Router…'
                      : 'Switch to Mock Demo'}
                  </button>

                  <a
                    href="/cgi-bin/luci/"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="popover-item"
                    onClick={() => setAccountOpen(false)}
                  >
                    <IconExternal size={14} /> Open LuCI
                  </a>

                  <button
                    type="button"
                    class="popover-item danger-text"
                    onClick={() => {
                      setAccountOpen(false);
                      props.onLogout();
                    }}
                  >
                    <IconLogout size={14} /> Sign Out
                  </button>
                </div>
              </Show>
            </div>
          </div>
        </header>

        <main class="shell-content">{props.children}</main>
      </div>

      <Show when={searchOpen()}>
        <div
          class="dialog-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div class="search-modal" role="dialog" aria-label="Quick search">
            <div class="search-modal-input">
              <IconSearch size={16} />
              <input
                type="text"
                autofocus
                placeholder="Jump to a page or search client devices…"
                value={searchQuery()}
                onInput={(e) => setSearchQuery(e.currentTarget.value)}
              />
              <kbd class="kbd">Esc</kbd>
            </div>
            <div class="search-results">
              <Show when={searchResults().pages.length > 0}>
                <div class="search-group">
                  <div class="search-group-title">Pages</div>
                  <For each={searchResults().pages}>
                    {(item) => (
                      <button
                        type="button"
                        class="search-item"
                        onClick={() => {
                          props.onNavigate(item.id);
                          setSearchOpen(false);
                        }}
                      >
                        <Dynamic component={item.icon} size={15} />
                        <span>{item.label}</span>
                      </button>
                    )}
                  </For>
                </div>
              </Show>

              <Show when={searchResults().matchedClients.length > 0}>
                <div class="search-group">
                  <div class="search-group-title">Clients</div>
                  <For each={searchResults().matchedClients}>
                    {(client) => (
                      <button
                        type="button"
                        class="search-item"
                        onClick={() => {
                          props.onNavigate('clients');
                          setSearchOpen(false);
                        }}
                      >
                        <Show
                          when={client.connection === 'wifi'}
                          fallback={<IconEthernet size={15} />}
                        >
                          <IconWifi size={15} />
                        </Show>
                        <span>{client.name}</span>
                        <span class="search-item-meta mono">{client.ip}</span>
                      </button>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
