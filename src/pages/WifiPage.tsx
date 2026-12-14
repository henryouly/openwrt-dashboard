import { IconWifi } from '../components/Icons';
import { WifiInterfaceSnapshot } from '../types/ubus';
import { frequencyToBand } from '../utils/format';

interface WifiPageProps {
  wifi: WifiInterfaceSnapshot[];
}

export function WifiPage({ wifi }: WifiPageProps) {
  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">WiFi</h1>
          <p className="page-subtitle">
            Active wireless interfaces, radio channels, encryption, and associated stations via <code>iwinfo</code>.
          </p>
        </div>
      </div>

      {wifi.length === 0 ? (
        <section className="card">
          <div className="card-body" style={{ paddingTop: 20 }}>
            <p className="muted-text">
              No wireless radios reported by <code>iwinfo.devices</code>. Ensure{' '}
              <code>rpcd-mod-iwinfo</code> is installed and wireless radios are enabled.
            </p>
          </div>
        </section>
      ) : (
        <div className="topo-grid">
          {wifi.map((radio) => (
            <section
              key={`${radio.apId ?? 'gw'}-${radio.device}`}
              className="card"
            >
              <div className="card-header">
                <h3 className="card-title">
                  <span className="card-title-icon">
                    <IconWifi size={14} />
                  </span>
                  {radio.info.ssid || radio.device}
                  <span className="pill">
                    {radio.apName ?? 'Gateway'}
                  </span>
                </h3>
                <span className="pill pill-ok">
                  {radio.stations.length}{' '}
                  {radio.stations.length === 1 ? 'client' : 'clients'}
                </span>
              </div>
              <div className="card-body">
                <dl className="spec-grid">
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
                    <dd className="mono">{radio.device}</dd>
                  </div>
                  <div>
                    <dt>BSSID</dt>
                    <dd className="mono">{radio.info.bssid ?? '—'}</dd>
                  </div>
                </dl>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
