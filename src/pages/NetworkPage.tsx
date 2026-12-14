import { IconEthernet, IconGlobe } from '../components/Icons';
import {
  NetworkDeviceStatusMap,
  NetworkInterfaceStatus,
} from '../types/ubus';
import { formatBytes, formatPortSpeed, formatUptime } from '../utils/format';

interface NetworkPageProps {
  interfaces: NetworkInterfaceStatus[];
  devices: NetworkDeviceStatusMap;
}

export function NetworkPage({ interfaces, devices }: NetworkPageProps) {
  const physicalPorts = Object.entries(devices).filter(([name, dev]) => {
    if (name === 'lo' || name.startsWith('br-') || dev.type === 'bridge') {
      return false;
    }
    return /^(eth|lan|wan|sfp)/i.test(name);
  });

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Network &amp; Ports</h1>
          <p className="page-subtitle">
            Physical Ethernet port states and logical OpenWRT network interfaces.
          </p>
        </div>
      </div>

      {physicalPorts.length > 0 && (
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">
              <span className="card-title-icon">
                <IconEthernet size={14} />
              </span>
              Switch &amp; Ethernet Ports
            </h3>
          </div>
          <div className="card-body">
            <div className="port-panel">
              {physicalPorts.map(([name, dev]) => {
                const isUp = Boolean(dev.up && dev.carrier !== false);
                return (
                  <div
                    key={name}
                    className={`port-tile ${isUp ? 'up' : ''}`}
                    title={dev.macaddr ? `${name} (${dev.macaddr})` : name}
                  >
                    <div className="port-jack">
                      <span className="port-led" />
                    </div>
                    <span className="port-name">{name}</span>
                    <span className="port-speed">
                      {isUp ? formatPortSpeed(dev.speed) : 'Down'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="card">
        <div className="card-header">
          <h3 className="card-title">
            <span className="card-title-icon">
              <IconGlobe size={14} />
            </span>
            Interfaces
          </h3>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Interface</th>
                <th>Status</th>
                <th>Device</th>
                <th>Protocol</th>
                <th>IPv4 Address</th>
                <th>Uptime</th>
                <th>RX / TX</th>
              </tr>
            </thead>
            <tbody>
              {interfaces.length === 0 ? (
                <tr>
                  <td colSpan={7} className="muted-text">
                    No interfaces returned by <code>network.interface.dump</code>.
                  </td>
                </tr>
              ) : (
                interfaces.map((iface) => {
                  const devName = iface.l3_device ?? iface.device ?? '—';
                  const stats = devName !== '—' ? devices[devName]?.statistics : undefined;
                  const ip4 = iface['ipv4-address']?.[0];
                  return (
                    <tr key={iface.interface}>
                      <td>
                        <strong>{iface.interface.toUpperCase()}</strong>
                      </td>
                      <td>
                        <span className={`pill ${iface.up ? 'pill-ok' : 'pill-bad'}`}>
                          {iface.up ? 'Up' : 'Down'}
                        </span>
                      </td>
                      <td className="mono muted-text">{devName}</td>
                      <td>{iface.proto ?? '—'}</td>
                      <td className="mono">
                        {ip4 ? `${ip4.address}/${ip4.mask}` : '—'}
                      </td>
                      <td className="muted-text">
                        {iface.uptime != null ? formatUptime(iface.uptime) : '—'}
                      </td>
                      <td className="mono muted-text">
                        {stats
                          ? `${formatBytes(stats.rx_bytes)} / ${formatBytes(stats.tx_bytes)}`
                          : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
