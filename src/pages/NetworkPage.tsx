import { createMemo, For, Show } from 'solid-js';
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

export function NetworkPage(props: NetworkPageProps) {
  const physicalPorts = createMemo(() =>
    Object.entries(props.devices).filter(([name, dev]) => {
      if (name === 'lo' || name.startsWith('br-') || dev.type === 'bridge') {
        return false;
      }
      return /^(eth|lan|wan|sfp)/i.test(name);
    }),
  );

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Network &amp; Ports</h1>
          <p class="page-subtitle">
            Physical Ethernet port states and logical OpenWRT network interfaces.
          </p>
        </div>
      </div>

      <Show when={physicalPorts().length > 0}>
        <section class="card">
          <div class="card-header">
            <h3 class="card-title">
              <span class="card-title-icon">
                <IconEthernet size={14} />
              </span>
              Switch &amp; Ethernet Ports
            </h3>
          </div>
          <div class="card-body">
            <div class="port-panel">
              <For each={physicalPorts()}>
                {([name, dev]) => {
                  const isUp = Boolean(dev.up && dev.carrier !== false);
                  return (
                    <div
                      class={`port-tile ${isUp ? 'up' : ''}`}
                      title={dev.macaddr ? `${name} (${dev.macaddr})` : name}
                    >
                      <div class="port-jack">
                        <span class="port-led" />
                      </div>
                      <span class="port-name">{name}</span>
                      <span class="port-speed">
                        {isUp ? formatPortSpeed(dev.speed) : 'Down'}
                      </span>
                    </div>
                  );
                }}
              </For>
            </div>
          </div>
        </section>
      </Show>

      <section class="card">
        <div class="card-header">
          <h3 class="card-title">
            <span class="card-title-icon">
              <IconGlobe size={14} />
            </span>
            Interfaces
          </h3>
        </div>
        <div class="table-wrap">
          <table class="table">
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
              <Show
                when={props.interfaces.length > 0}
                fallback={
                  <tr>
                    <td colSpan={7} class="muted-text">
                      No interfaces returned by <code>network.interface.dump</code>.
                    </td>
                  </tr>
                }
              >
                <For each={props.interfaces}>
                  {(iface) => {
                    const devName = iface.l3_device ?? iface.device ?? '—';
                    const stats = () =>
                      devName !== '—' ? props.devices[devName]?.statistics : undefined;
                    const ip4 = iface['ipv4-address']?.[0];
                    return (
                      <tr>
                        <td>
                          <strong>{iface.interface.toUpperCase()}</strong>
                        </td>
                        <td>
                          <span class={`pill ${iface.up ? 'pill-ok' : 'pill-bad'}`}>
                            {iface.up ? 'Up' : 'Down'}
                          </span>
                        </td>
                        <td class="mono muted-text">{devName}</td>
                        <td>{iface.proto ?? '—'}</td>
                        <td class="mono">
                          {ip4 ? `${ip4.address}/${ip4.mask}` : '—'}
                        </td>
                        <td class="muted-text">
                          {iface.uptime != null ? formatUptime(iface.uptime) : '—'}
                        </td>
                        <td class="mono muted-text">
                          {stats()
                            ? `${formatBytes(stats()!.rx_bytes)} / ${formatBytes(stats()!.tx_bytes)}`
                            : '—'}
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </Show>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
