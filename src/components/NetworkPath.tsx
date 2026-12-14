import { createMemo, For, Show } from 'solid-js';

interface ApBranch {
  id: string;
  name: string;
  online: boolean;
  clientCount: number;
}

interface NetworkPathProps {
  online: boolean;
  gatewayName: string;
  wifiCount: number;
  wiredCount: number;
  aps: ApBranch[];
  onSelectClients: (filter: 'wifi' | 'wired') => void;
  onSelectDevices: () => void;
}

type BranchItem = {
  key: string;
  kind: 'wifi' | 'wired' | 'ap';
  label: string;
  sub: string;
  up: boolean;
  busy: boolean;
  onClick: () => void;
};

export function NetworkPath(props: NetworkPathProps) {
  const internetX = 48;
  const gatewayX = 205;
  const branchX = 395;
  const midY = 78;

  const plural = (count: number) =>
    `${count} ${count === 1 ? 'device' : 'devices'}`;

  const branches = createMemo<BranchItem[]>(() => [
    {
      key: 'wifi',
      kind: 'wifi',
      label: 'WiFi',
      sub: plural(props.wifiCount),
      up: true,
      busy: props.wifiCount > 0,
      onClick: () => props.onSelectClients('wifi'),
    },
    {
      key: 'wired',
      kind: 'wired',
      label: 'Wired',
      sub: plural(props.wiredCount),
      up: true,
      busy: props.wiredCount > 0,
      onClick: () => props.onSelectClients('wired'),
    },
    ...props.aps.slice(0, 2).map((ap) => ({
      key: ap.id,
      kind: 'ap' as const,
      label: ap.name,
      sub: ap.online ? plural(ap.clientCount) : 'Offline',
      up: ap.online,
      busy: ap.online && ap.clientCount > 0,
      onClick: () => props.onSelectDevices(),
    })),
  ]);

  const ys = createMemo(() => {
    const list = branches();
    const step = list.length > 1 ? Math.min(54, 120 / (list.length - 1)) : 0;
    return list.map((_, idx) => midY + (idx - (list.length - 1) / 2) * step);
  });

  const curve = (x1: number, y1: number, x2: number, y2: number) =>
    `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;

  return (
    <div class="net-path-wrap">
      <svg
        class="net-path-svg"
        viewBox="0 0 540 162"
        role="img"
        aria-label="Network path from Internet through gateway to WiFi, wired devices, and access points"
      >
        {/* Internet -> Gateway */}
        <path
          d={`M${internetX + 21},${midY} L${gatewayX - 23},${midY}`}
          fill="none"
          stroke={props.online ? 'var(--accent)' : 'var(--line-strong)'}
          stroke-width="2"
          class={props.online ? 'flow-line' : undefined}
          stroke-dasharray={props.online ? undefined : '4 6'}
        />

        {/* Gateway -> Branches */}
        <For each={branches()}>
          {(branch, idx) => (
            <path
              d={curve(gatewayX + 23, midY, branchX - 20, ys()[idx()])}
              fill="none"
              stroke={branch.busy ? 'var(--live)' : 'var(--line-strong)'}
              stroke-width="2"
              class={branch.busy ? 'flow-line' : undefined}
              stroke-dasharray={branch.busy ? undefined : '4 6'}
            />
          )}
        </For>

        {/* Internet Node */}
        <g transform={`translate(${internetX}, ${midY})`}>
          <circle r="20" class="path-node-circle" />
          <g
            transform="translate(-9, -9)"
            fill="none"
            stroke="var(--muted)"
            stroke-width="1.6"
          >
            <circle cx="9" cy="9" r="7.5" />
            <path d="M1.5 9h15M9 1.5a11 11 0 0 1 0 15 11 11 0 0 1 0-15" />
          </g>
          <circle
            cx="14"
            cy="-14"
            r="4.2"
            fill={props.online ? 'var(--ok)' : 'var(--bad)'}
          />
          <text y="35" text-anchor="middle" class="path-node-title">
            Internet
          </text>
        </g>

        {/* Gateway Node */}
        <g transform={`translate(${gatewayX}, ${midY})`}>
          <circle r="22" class="path-node-circle gateway" />
          <g
            transform="translate(-9, -9)"
            fill="none"
            stroke="var(--accent)"
            stroke-width="1.7"
          >
            <rect x="1.5" y="9" width="15" height="6.5" rx="1.5" />
            <path d="M5 9V3.5M13 9V5" />
            <circle cx="5" cy="12.2" r="0.8" fill="var(--accent)" stroke="none" />
            <circle cx="8" cy="12.2" r="0.8" fill="var(--accent)" stroke="none" />
          </g>
          <circle cx="15" cy="-15" r="4.2" fill="var(--ok)" />
          <text y="37" text-anchor="middle" class="path-node-title">
            {props.gatewayName}
          </text>
          <text y="51" text-anchor="middle" class="path-node-sub">
            Gateway
          </text>
        </g>

        {/* Branch Nodes */}
        <For each={branches()}>
          {(branch, idx) => (
            <g
              transform={`translate(${branchX}, ${ys()[idx()]})`}
              class="path-clickable"
              onClick={() => branch.onClick()}
            >
              <circle r="17" class="path-node-circle" />
              <Show when={branch.kind === 'wifi'}>
                <g
                  transform="translate(-8, -8)"
                  fill="none"
                  stroke="var(--muted)"
                  stroke-width="1.6"
                  stroke-linecap="round"
                >
                  <path d="M2 6.5a10 10 0 0 1 12 0" />
                  <path d="M4.5 9.5a6 6 0 0 1 7 0" />
                  <circle cx="8" cy="12.8" r="1" fill="var(--muted)" stroke="none" />
                </g>
              </Show>
              <Show when={branch.kind === 'wired'}>
                <g
                  transform="translate(-8, -8)"
                  fill="none"
                  stroke="var(--muted)"
                  stroke-width="1.6"
                  stroke-linecap="round"
                >
                  <rect x="2" y="2.5" width="12" height="11" rx="2" />
                  <path d="M5.5 6v3M8 6v3M10.5 6v3" />
                </g>
              </Show>
              <Show when={branch.kind === 'ap'}>
                <g
                  transform="translate(-8, -8)"
                  fill="none"
                  stroke="var(--muted)"
                  stroke-width="1.5"
                  stroke-linecap="round"
                >
                  <ellipse cx="8" cy="10.5" rx="6" ry="2.5" />
                  <path d="M5.2 6.5a4 4 0 0 1 5.6 0" />
                  <circle cx="8" cy="10.5" r="0.8" fill="var(--muted)" stroke="none" />
                </g>
              </Show>
              <circle
                cx="12"
                cy="-12"
                r="3.8"
                fill={branch.up ? 'var(--ok)' : 'var(--bad)'}
              />
              <text x="26" y="-2" class="path-node-title">
                {branch.label}
              </text>
              <text x="26" y="12" class="path-node-sub">
                {branch.sub}
              </text>
            </g>
          )}
        </For>
      </svg>
    </div>
  );
}
