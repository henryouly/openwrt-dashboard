import { FormEvent, useState } from 'react';
import { ConnectParams } from '../hooks/useRouterData';
import { UbusMode } from '../types/ubus';

interface LoginPageProps {
  defaultEndpoint: string;
  defaultUsername: string;
  busy: boolean;
  error: string | null;
  onConnect: (params: ConnectParams) => Promise<void>;
}

export function LoginPage({
  defaultEndpoint,
  defaultUsername,
  busy,
  error,
  onConnect,
}: LoginPageProps) {
  const [mode, setMode] = useState<UbusMode>('live');
  const [endpoint, setEndpoint] = useState(defaultEndpoint || '/ubus');
  const [username, setUsername] = useState(defaultUsername || 'root');
  const [password, setPassword] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await onConnect({
      mode,
      endpoint: endpoint.trim() || '/ubus',
      username: username.trim() || 'root',
      password,
    });
  };

  return (
    <div className="login-page">
      <div className="login-box">
        <div className="login-brand">
          <div className="brand-badge large" aria-hidden="true">
            N
          </div>
          <h1>Sign in to OpenWRT</h1>
          <p className="muted-text">
            Manage your router directly over <code>/ubus</code>
          </p>
        </div>

        <form className="login-card" onSubmit={(e) => void handleSubmit(e)}>
          <div className="segmented" role="tablist" aria-label="Connection mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              className={`seg-btn ${mode === 'live' ? 'active' : ''}`}
              onClick={() => setMode('live')}
            >
              Live Router
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'mock'}
              className={`seg-btn ${mode === 'mock' ? 'active' : ''}`}
              onClick={() => setMode('mock')}
            >
              Mock Demo
            </button>
          </div>

          {error && (
            <div className="banner banner-bad" role="alert">
              {error}
            </div>
          )}

          {mode === 'live' && (
            <label className="field">
              <span>ubus Endpoint</span>
              <input
                className="input"
                type="text"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="/ubus"
                required
              />
            </label>
          )}

          <label className="field">
            <span>Username</span>
            <input
              className="input"
              type="text"
              autoComplete="username"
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
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'mock' ? 'Optional in mock mode' : ''}
            />
          </label>

          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={busy}
          >
            {busy
              ? 'Signing in…'
              : mode === 'mock'
                ? 'Open Simulated Router'
                : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
