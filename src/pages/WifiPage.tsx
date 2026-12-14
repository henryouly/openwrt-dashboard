import { For, Show } from 'solid-js';
import { IconWifi } from '../components/Icons';
import { WifiInterfaceSnapshot } from '../types/ubus';
import { frequencyToBand } from '../utils/format';

interface WifiPageProps {
  wifi: WifiInterfaceSnapshot[];
}

export function WifiPage(props: WifiPageProps) {
  return (
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">WiFi</h1>
          <p class="page-subtitle">
            Active wireless interfaces, radio channels, encryption, and associated stations via <code>iwinfo</code>.
          </p>
        </div>
      </div>

      <Show
        when={props.wifi.length > 0}
        fallback={
          <section class="card">
            <div class="card-body" style={{ 'padding-top': '20px' }}>
              <p class="muted-text">
                No wireless radios reported by <code>iwinfo.devices</code>. Ensure{' '}
                <code>rpcd-mod-iwinfo</code> is installed and wireless radios are enabled.
              </p>
            </div>
          </section>
        }
      >
        <div class="topo-grid">
          <For each={props.wifi}>
            {(radio) => (
              <section class="card">
                <div class="card-header">
                  <h3 class="card-title">
                    <span class="card-title-icon">
                      <IconWifi size={14} />
                    </span>
                    {radio.info.ssid || radio.device}
                    <span class="pill">
                      {radio.apName ?? 'Gateway'}
                    </span>
                  </h3>
                  <span class="pill pill-ok">
                    {radio.stations.length}{' '}
                    {radio.stations.length === 1 ? 'client' : 'clients'}
                  </span>
                </div>
                <div class="card-body">
                  <dl class="spec-grid">
                    <div>
                      <dt>Band / Channel</dt>
                      <dd>
                        {frequencyToBand(radio.info.frequency)} &middot; Ch{' '}
                        {radio.info.channel ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt>Frequency</dt>
                      <dd>
                        {radio.info.frequency
                          ? `${(radio.info.frequency / 1000).toFixed(3)} GHz`
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt>Encryption</dt>
                      <dd>{radio.info.encryption?.description ?? '—'}</dd>
                    </div>
                    <div>
                      <dt>TX Power / Noise</dt>
                      <dd>
                        {radio.info.txpower != null ? `${radio.info.txpower} dBm` : '—'}{' '}
                        / {radio.info.noise != null ? `${radio.info.noise} dBm` : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt>Interface</dt>
                      <dd class="mono">{radio.device}</dd>
                    </div>
                    <div>
                      <dt>BSSID</dt>
                      <dd class="mono">{radio.info.bssid ?? '—'}</dd>
                    </div>
                  </dl>
                </div>
              </section>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
