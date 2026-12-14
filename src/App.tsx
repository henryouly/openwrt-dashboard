import { createMemo, createSignal, Match, onCleanup, onMount, Show, Switch } from 'solid-js';
import { LoginPage } from './components/LoginPage';
import { NavRoute, Shell } from './components/Shell';
import { useRouterData } from './hooks/useRouterData';
import { ClientsPage } from './pages/ClientsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DevicesPage } from './pages/DevicesPage';
import { LogsPage } from './pages/LogsPage';
import { NetworkPage } from './pages/NetworkPage';
import { SettingsPage } from './pages/SettingsPage';
import { TopologyPage } from './pages/TopologyPage';
import { WifiPage } from './pages/WifiPage';
import { UbusMode } from './types/ubus';

const VALID_ROUTES: NavRoute[] = [
  'dashboard',
  'topology',
  'devices',
  'clients',
  'wifi',
  'network',
  'logs',
  'settings',
];

function readRouteFromHash(): NavRoute {
  const cleaned = window.location.hash.replace(/^#\/?/, '').split('/')[0];
  if (VALID_ROUTES.includes(cleaned as NavRoute)) {
    return cleaned as NavRoute;
  }
  return 'dashboard';
}

export function App() {
  const data = useRouterData();
  const [route, setRoute] = createSignal<NavRoute>(readRouteFromHash());
  const [clientFilter, setClientFilter] = createSignal<'all' | 'wifi' | 'wired'>(
    'all',
  );

  onMount(() => {
    const onHashChange = () => setRoute(readRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    onCleanup(() => window.removeEventListener('hashchange', onHashChange));
  });

  const navigate = (
    nextRoute: NavRoute,
    nextClientFilter?: 'all' | 'wifi' | 'wired',
  ) => {
    if (nextClientFilter) {
      setClientFilter(nextClientFilter);
    }
    setRoute(nextRoute);
    window.location.hash = nextRoute === 'dashboard' ? '#/' : `#/${nextRoute}`;
  };

  const handleSwitchMode = (nextMode: UbusMode) => {
    if (nextMode === 'mock') {
      void data.connect({
        mode: 'mock',
        endpoint: data.endpoint,
        username: 'root',
        password: '',
      });
    } else {
      void data.disconnect();
    }
  };

  const showLogin = () =>
    data.connectionState === 'disconnected' ||
    (data.connectionState === 'connecting' && !data.board);

  const alertCount = createMemo(
    () =>
      data.events.filter((e) => e.severity === 'warn' || e.severity === 'bad')
        .length,
  );

  return (
    <Show
      when={!showLogin()}
      fallback={
        <LoginPage
          defaultEndpoint={data.endpoint}
          defaultUsername={data.username}
          busy={data.connectionState === 'connecting'}
          error={data.error}
          onConnect={data.connect}
        />
      }
    >
      <Shell
        route={route()}
        onNavigate={navigate}
        mode={data.mode}
        username={data.username}
        connectionState={data.connectionState}
        board={data.board}
        wan={data.wan}
        clients={data.clients}
        alertCount={alertCount()}
        pollIntervalMs={data.pollIntervalMs}
        isPollingPaused={data.isPollingPaused}
        onPollIntervalChange={data.setPollIntervalMs}
        onTogglePause={data.togglePollingPaused}
        onSwitchMode={handleSwitchMode}
        onLogout={() => void data.disconnect()}
      >
        <Show when={data.statusMessage}>
          <div
            class="banner banner-info"
            role="status"
            style={{ 'max-width': '1280px', margin: '0 auto 14px' }}
          >
            {data.statusMessage}
          </div>
        </Show>

        <Show when={data.error}>
          <div
            class="banner banner-bad"
            role="alert"
            style={{ 'max-width': '1280px', margin: '0 auto 14px' }}
          >
            {data.error}
          </div>
        </Show>

        <Switch>
          <Match when={route() === 'dashboard'}>
            <DashboardPage data={data} onNavigate={navigate} />
          </Match>
          <Match when={route() === 'topology'}>
            <TopologyPage data={data} onNavigate={navigate} />
          </Match>
          <Match when={route() === 'devices'}>
            <DevicesPage data={data} />
          </Match>
          <Match when={route() === 'clients'}>
            <ClientsPage
              clients={data.clients}
              filter={clientFilter()}
              onFilterChange={setClientFilter}
            />
          </Match>
          <Match when={route() === 'wifi'}>
            <WifiPage wifi={data.wifi} />
          </Match>
          <Match when={route() === 'network'}>
            <NetworkPage interfaces={data.interfaces} devices={data.devices} />
          </Match>
          <Match when={route() === 'logs'}>
            <LogsPage events={data.events} onRefresh={data.refreshNow} />
          </Match>
          <Match when={route() === 'settings'}>
            <SettingsPage data={data} />
          </Match>
        </Switch>
      </Shell>
    </Show>
  );
}

export default App;
