interface IconProps {
  size?: number;
  class?: string;
}

const baseProps = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 1.75,
  'stroke-linecap': 'round' as const,
  'stroke-linejoin': 'round' as const,
  class: className,
  'aria-hidden': true as const,
});

export function IconDashboard(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export function IconTopology(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <rect x="9" y="3" width="6" height="5" rx="1.2" />
      <rect x="3" y="16" width="6" height="5" rx="1.2" />
      <rect x="15" y="16" width="6" height="5" rx="1.2" />
      <path d="M12 8v4M6 16v-2.5A1.5 1.5 0 0 1 7.5 12h9a1.5 1.5 0 0 1 1.5 1.5V16" />
    </svg>
  );
}

export function IconClients(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <rect x="3" y="4" width="13" height="10" rx="1.8" />
      <path d="M7 18h5M9.5 14v4" />
      <rect x="16" y="10" width="5" height="9" rx="1.2" />
    </svg>
  );
}

export function IconWifi(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <path d="M5 12.55a11 11 0 0 1 14 0" />
      <path d="M8.5 16a6 6 0 0 1 7 0" />
      <path d="M2 8.82a15 15 0 0 1 20 0" />
      <circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconEthernet(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <rect x="4" y="4" width="16" height="16" rx="2.5" />
      <path d="M8 9v4M12 9v4M16 9v4M8 16h8" />
    </svg>
  );
}

export function IconGlobe(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18" />
    </svg>
  );
}

export function IconRouter(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <rect x="3" y="13" width="18" height="7" rx="2" />
      <path d="M7 13V7M17 13V9" />
      <circle cx="7.5" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="11" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
      <path d="M15 16.5h2.5" />
    </svg>
  );
}

export function IconLog(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  );
}

export function IconSettings(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props.class)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function IconBell(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 17, props.class)}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <path d="M10.3 20a2 2 0 0 0 3.4 0" />
    </svg>
  );
}

export function IconExternal(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props.class)}>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}

export function IconLogout(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props.class)}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

export function IconPulse(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props.class)}>
      <path d="M3 12h4l2.5-7 5 14 2.5-7H21" />
    </svg>
  );
}

export function IconChip(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props.class)}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </svg>
  );
}

export function IconPower(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props.class)}>
      <path d="M12 2v10" />
      <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
    </svg>
  );
}

export function IconChart(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props.class)}>
      <path d="M4 19V9M10 19V5M16 19v-7M22 19v-4" />
    </svg>
  );
}

export function IconShield(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 16, props.class)}>
      <path d="M12 3 5 6v6c0 5 3.5 8 7 9 3.5-1 7-4 7-9V6l-7-3Z" />
    </svg>
  );
}

export function IconAccessPoint(props: IconProps) {
  return (
    <svg {...baseProps(props.size ?? 18, props.class)}>
      <ellipse cx="12" cy="15.5" rx="8.5" ry="3.5" />
      <path d="M3.5 15.5v2c0 1.9 3.8 3.5 8.5 3.5s8.5-1.6 8.5-3.5v-2" />
      <path d="M8.5 9.5a5 5 0 0 1 7 0" />
      <path d="M5.5 6.5a9.5 9.5 0 0 1 13 0" />
      <circle cx="12" cy="15.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
