import { createSignal, Show } from 'solid-js';
import { ConnectParams } from '../hooks/useRouterData';
import { UbusMode } from '../types/ubus';

interface LoginPageProps {
  defaultEndpoint: string;
  defaultUsername: string;
  busy: boolean;
  error: string | null;
  onConnect: (params: ConnectParams) => Promise<void>;
}

export function LoginPage(props: LoginPageProps) {
  const [mode, setMode] = createSignal<UbusMode>('live');
  const [endpoint, setEndpoint] = createSignal(props.defaultEndpoint || '/ubus');
  const [username, setUsername] = createSignal(props.defaultUsername || 'root');
  const [password, setPassword] = createSignal('');

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    await props.onConnect({
      mode: mode(),
      endpoint: endpoint().trim() || '/ubus',
      username: username().trim() || 'root',
      password: password(),
    });
  };

  return (
    <div class="login-page">
      <div class="login-box">
        <div class="login-brand">
          <div class="brand-badge large" aria-hidden="true">
            N
          </div>
          <h1>Sign in to OpenWRT</h1>
          <p class="muted-text">
            Manage your router directly over <code>/ubus</code>
          </p>
        </div>

        <form class="login-card" onSubmit={(e) => void handleSubmit(e)}>
          <div class="segmented" role="tablist" aria-label="Connection mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode() === 'live'}
              class={`seg-btn ${mode() === 'live' ? 'active' : ''}`}
              onClick={() => setMode('live')}
            >
              Live Router
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode() === 'mock'}
              class={`seg-btn ${mode() === 'mock' ? 'active' : ''}`}
              onClick={() => setMode('mock')}
            >
              Mock Demo
            </button>
          </div>

          <Show when={props.error}>
            <div class="banner banner-bad" role="alert">
              {props.error}
            </div>
          </Show>

          <Show when={mode() === 'live'}>
            <label class="field">
              <span>ubus Endpoint</span>
              <input
                class="input"
                type="text"
                value={endpoint()}
                onInput={(e) => setEndpoint(e.currentTarget.value)}
                placeholder="/ubus"
                required
              />
            </label>
          </Show>

          <label class="field">
            <span>Username</span>
            <input
              class="input"
              type="text"
              autocomplete="username"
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
              autocomplete="current-password"
              value={password()}
              onInput={(e) => setPassword(e.currentTarget.value)}
              placeholder={mode() === 'mock' ? 'Optional in mock mode' : ''}
            />
          </label>

          <button
            type="submit"
            class="btn btn-primary btn-full"
            disabled={props.busy}
          >
            {props.busy
              ? 'Signing in…'
              : mode() === 'mock'
                ? 'Open Simulated Router'
                : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
