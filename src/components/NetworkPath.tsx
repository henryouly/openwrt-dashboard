interface NetworkPathProps {
  online: boolean;
  gatewayName: string;
  wifiCount: number;
  wiredCount: number;
  onSelectBranch: (filter: 'wifi' | 'wired') => void;
}

export function NetworkPath({
  online,
  gatewayName,
  wifiCount,
  wiredCount,
  onSelectBranch,
}: NetworkPathProps) {
  const internetX = 52;
  const gatewayX = 215;
  const branchX = 405;
  const midY = 74;
  const wifiY = 38;
  const wiredY = 110;

  const curve = (x1: number, y1: number, x2: number, y2: number) =>
    `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;

  const plural = (count: number) =>
    `${count} ${count === 1 ? 'device' : 'devices'}`;

  return (
    <div className="net-path-wrap">
      <svg
        className="net-path-svg"
        viewBox="0 0 540 154"
        role="img"
        aria-label="Network path from Internet through gateway to WiFi and wired devices"
      >
        {/* Internet -> Gateway */}
        <path
          d={`M${internetX + 22},${midY} L${gatewayX - 24},${midY}`}
          fill="none"
          stroke={online ? 'var(--accent)' : 'var(--line-strong)'}
          strokeWidth="2"
          className={online ? 'flow-line' : undefined}
          strokeDasharray={online ? undefined : '4 6'}
        />

        {/* Gateway -> WiFi */}
        <path
          d={curve(gatewayX + 24, midY, branchX - 22, wifiY)}
          fill="none"
          stroke={wifiCount > 0 ? 'var(--live)' : 'var(--line-strong)'}
          strokeWidth="2"
          className={wifiCount > 0 ? 'flow-line' : undefined}
          strokeDasharray={wifiCount > 0 ? undefined : '4 6'}
        />

        {/* Gateway -> Wired */}
        <path
          d={curve(gatewayX + 24, midY, branchX - 22, wiredY)}
          fill="none"
          stroke={wiredCount > 0 ? 'var(--live)' : 'var(--line-strong)'}
          strokeWidth="2"
          className={wiredCount > 0 ? 'flow-line' : undefined}
          strokeDasharray={wiredCount > 0 ? undefined : '4 6'}
        />

        {/* Internet Node */}
        <g transform={`translate(${internetX}, ${midY})`}>
          <circle r="21" className="path-node-circle" />
          <g
            transform="translate(-9, -9)"
            fill="none"
            stroke="var(--muted)"
            strokeWidth="1.6"
          >
            <circle cx="9" cy="9" r="7.5" />
            <path d="M1.5 9h15M9 1.5a11 11 0 0 1 0 15 11 11 0 0 1 0-15" />
          </g>
          <circle
            cx="15"
            cy="-15"
            r="4.5"
            fill={online ? 'var(--ok)' : 'var(--bad)'}
          />
          <text y="36" textAnchor="middle" className="path-node-title">
            Internet
          </text>
        </g>

        {/* Gateway Node */}
        <g transform={`translate(${gatewayX}, ${midY})`}>
          <circle r="23" className="path-node-circle gateway" />
          <g
            transform="translate(-9, -9)"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.7"
          >
            <rect x="1.5" y="9" width="15" height="6.5" rx="1.5" />
            <path d="M5 9V3.5M13 9V5" />
            <circle cx="5" cy="12.2" r="0.8" fill="var(--accent)" stroke="none" />
            <circle cx="8" cy="12.2" r="0.8" fill="var(--accent)" stroke="none" />
          </g>
          <circle cx="16" cy="-16" r="4.5" fill="var(--ok)" />
          <text y="38" textAnchor="middle" className="path-node-title">
            {gatewayName}
          </text>
          <text y="52" textAnchor="middle" className="path-node-sub">
            Gateway
          </text>
        </g>

        {/* WiFi Branch */}
        <g
          transform={`translate(${branchX}, ${wifiY})`}
          className="path-clickable"
          onClick={() => onSelectBranch('wifi')}
        >
          <circle r="19" className="path-node-circle" />
          <g
            transform="translate(-8, -8)"
            fill="none"
            stroke="var(--muted)"
            strokeWidth="1.6"
            strokeLinecap="round"
          >
            <path d="M2 6.5a10 10 0 0 1 12 0" />
            <path d="M4.5 9.5a6 6 0 0 1 7 0" />
            <circle cx="8" cy="12.8" r="1" fill="var(--muted)" stroke="none" />
          </g>
          <circle
            cx="13"
            cy="-13"
            r="4"
            fill={wifiCount > 0 ? 'var(--ok)' : 'var(--faint)'}
          />
          <text x="29" y="-2" className="path-node-title">
            WiFi
          </text>
          <text x="29" y="13" className="path-node-sub">
            {plural(wifiCount)}
          </text>
        </g>

        {/* Wired Branch */}
        <g
          transform={`translate(${branchX}, ${wiredY})`}
          className="path-clickable"
          onClick={() => onSelectBranch('wired')}
        >
          <circle r="19" className="path-node-circle" />
          <g
            transform="translate(-8, -8)"
            fill="none"
            stroke="var(--muted)"
            strokeWidth="1.6"
            strokeLinecap="round"
          >
            <rect x="2" y="2.5" width="12" height="11" rx="2" />
            <path d="M5.5 6v3M8 6v3M10.5 6v3" />
          </g>
          <circle
            cx="13"
            cy="-13"
            r="4"
            fill={wiredCount > 0 ? 'var(--ok)' : 'var(--faint)'}
          />
          <text x="29" y="-2" className="path-node-title">
            Wired
          </text>
          <text x="29" y="13" className="path-node-sub">
            {plural(wiredCount)}
          </text>
        </g>
      </svg>
    </div>
  );
}
