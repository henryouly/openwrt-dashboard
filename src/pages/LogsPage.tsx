import { useMemo, useState } from 'react';
import { IconBell, IconShield, IconWifi } from '../components/Icons';
import { ActivityEvent } from '../types/ubus';
import { formatRelativeTime } from '../utils/format';

interface LogsPageProps {
  events: ActivityEvent[];
  onRefresh: () => Promise<void>;
}

export function LogsPage({ events, onRefresh }: LogsPageProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      if (category !== 'all' && ev.category !== category) return false;
      if (!q) return true;
      return (
        ev.message.toLowerCase().includes(q) ||
        (ev.detail?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [events, category, query]);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">System Log</h1>
          <p className="page-subtitle">
            Recent router activity, WiFi associations, and authentication events.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void onRefresh()}
        >
          Refresh
        </button>
      </div>

      <div className="toolbar">
        <div className="segmented">
          {(['all', 'wifi', 'network', 'auth', 'system'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`seg-btn ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat[0].toUpperCase() + cat.slice(1)}
            </button>
          ))}
        </div>

        <input
          className="input toolbar-search"
          type="search"
          placeholder="Search log entries…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <section className="card">
        <div className="card-body" style={{ paddingTop: 6 }}>
          {filtered.length === 0 ? (
            <p className="muted-text" style={{ padding: '18px 0' }}>
              No log entries available. On live routers, ensure <code>file.exec</code>{' '}
              for <code>/sbin/logread</code> is allowed in your rpcd ACL.
            </p>
          ) : (
            <div className="activity-list">
              {filtered.map((ev) => (
                <div key={ev.id} className="activity-row">
                  <span className={`activity-icon sev-${ev.severity}`}>
                    {ev.category === 'wifi' ? (
                      <IconWifi size={13} />
                    ) : ev.category === 'auth' ? (
                      <IconShield size={13} />
                    ) : (
                      <IconBell size={13} />
                    )}
                  </span>
                  <div className="activity-content">
                    <div className="activity-msg">{ev.message}</div>
                    {ev.detail && (
                      <div className="activity-detail">{ev.detail}</div>
                    )}
                  </div>
                  <span className="activity-time">
                    {formatRelativeTime(ev.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
