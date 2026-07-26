const units = ['B', 'KB', 'MB', 'GB', 'TB'];

export function formatBytes(bytes: number) {
  if (bytes === 0) {
    return '0 B';
  }

  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  return `${value.toFixed(value >= 10 || exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

export function formatSpeed(speedMbps: number) {
  if (!Number.isFinite(speedMbps) || speedMbps <= 0) {
    return '- MB/s';
  }

  return `${speedMbps.toFixed(speedMbps >= 10 ? 1 : 2)} MB/s`;
}

export function formatDuration(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds)) {
    return '예상 시간 -';
  }

  if (seconds <= 1) {
    return '예상 시간 <1초';
  }

  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return minutes > 0 ? `예상 시간 ${minutes}분 ${rest}초` : `예상 시간 ${rest}초`;
}
