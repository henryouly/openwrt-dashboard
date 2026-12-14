import { createMemo, createSignal, For, Match, Show, Switch } from 'solid-js';
import { IconBell, IconShield, IconWifi } from '../components/Icons';
import { ActivityEvent } from '../types/ubus';
import { formatRelativeTime } from '../utils/format';

interface LogsPageProps {
  events: ActivityEvent[];
  onRefresh: () => Promise<void>;
}

const LOG_CATEGORIES = ['all', 'wifi', 'network', 'auth', 'system'] as const;

export function LogsPage(props: LogsPageProps) {
  const [query, setQuery] = createSignal('');
  const [category, setCategory] = createSignal<string>('all');

  const filtered = createMemo(() => {
    const q = query().trim().toLowerCase();
    const cat = category();
    return props.events.filter((ev) => {
      if (cat !== 'all' && ev.category !== cat) return false;
      if (!q) return true;
      return (
        ev.message.toLowerCase().includes(q) ||
        (ev.detail?.toLowerCase().includes(q) ?? false)
      );
    });
  });

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">System Log</h1>
          <p class="page-subtitle">
            Recent router activity, WiFi associations, and authentication events.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-secondary"
          onClick={() => void props.onRefresh()}
        >
          Refresh
        </button>
      </div>

      <div class="toolbar">
        <div class="segmented">
          <For each={LOG_CATEGORIES}>
            {(cat) => (
              <button
                type="button"
                class={`seg-btn ${category() === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat[0].toUpperCase() + cat.slice(1)}
              </button>
            )}
          </For>
        </div>

        <input
          class="input toolbar-search"
          type="search"
          placeholder="Search log entries…"
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
      </div>

      <section class="card">
        <div class="card-body" style={{ 'padding-top': '6px' }}>
          <Show
            when={filtered().length > 0}
            fallback={
              <p class="muted-text" style={{ padding: '18px 0' }}>
                No log entries available. On live routers, ensure <code>file.exec</code>{' '}
                for <code>/sbin/logread</code> is allowed in your rpcd ACL.
              </p>
            }
          >
            <div class="activity-list">
              <For each={filtered()}>
                {(ev) => (
                  <div class="activity-row">
                    <span class={`activity-icon sev-${ev.severity}`}>
                      <Switch fallback={<IconBell size={13} />}>
                        <Match when={ev.category === 'wifi'}>
                          <IconWifi size={13} />
                        </Match>
                        <Match when={ev.category === 'auth'}>
                          <IconShield size={13} />
                        </Match>
                      </Switch>
                    </span>
                    <div class="activity-content">
                      <div class="activity-msg">{ev.message}</div>
                      <Show when={ev.detail}>
                        <div class="activity-detail">{ev.detail}</div>
                      </Show>
                    </div>
                    <span class="activity-time">
                      {formatRelativeTime(ev.timestamp)}
                    </span>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </section>
    </div>
  );
}
