const LOAD_FIXED_POINT_SCALE = 65536;

export function decodeUbusLoad(rawLoad: number): number {
  return rawLoad / LOAD_FIXED_POINT_SCALE;
}

export function formatLoad(rawLoad: number): string {
  return decodeUbusLoad(rawLoad).toFixed(2);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const precision = unitIndex === 0 ? 0 : value >= 100 ? 0 : 1;
  return `${value.toFixed(precision)} ${units[unitIndex]}`;
}

export function formatBitrate(bytesPerSec: number): { value: string; unit: string } {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) {
    return { value: '0', unit: 'Kbps' };
  }
  const bps = bytesPerSec * 8;
  if (bps >= 1e9) {
    return { value: (bps / 1e9).toFixed(2), unit: 'Gbps' };
  }
  if (bps >= 1e6) {
    const mbps = bps / 1e6;
    return { value: mbps >= 100 ? Math.round(mbps).toString() : mbps.toFixed(1), unit: 'Mbps' };
  }
  if (bps >= 1e3) {
    return { value: Math.round(bps / 1e3).toString(), unit: 'Kbps' };
  }
  return { value: Math.round(bps).toString(), unit: 'bps' };
}

export function formatBitrateString(bytesPerSec: number): string {
  const { value, unit } = formatBitrate(bytesPerSec);
  return `${value} ${unit}`;
}

export function formatUptime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '0s';
  }

  const seconds = Math.floor(totalSeconds);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (minutes > 0 || hours > 0 || days > 0) parts.push(`${minutes}m`);
  if (days === 0 && hours === 0) parts.push(`${secs}s`);

  return parts.join(' ');
}

export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '—';
  }
  return `${Math.round(value)}%`;
}

export function formatLocalTime(unixSeconds: number): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) {
    return '—';
  }
  return new Date(unixSeconds * 1000).toLocaleString();
}

export function frequencyToBand(freqMhz?: number): string {
  if (!freqMhz) return 'WiFi';
  if (freqMhz >= 5925) return '6 GHz';
  if (freqMhz >= 4900) return '5 GHz';
  return '2.4 GHz';
}

export function formatPortSpeed(speed?: string): string {
  if (!speed) return 'Link';
  const match = speed.match(/^(\d+)/);
  if (!match) return speed;
  const mbps = Number(match[1]);
  if (mbps >= 1000) {
    const gbps = mbps / 1000;
    return `${Number.isInteger(gbps) ? gbps : gbps.toFixed(1)}G`;
  }
  return `${mbps}M`;
}
