/**
 * Normalize raw play_count values into non-negative integers.
 */
export function normalizePlayCount(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return 0
  return Math.floor(numeric)
}

/**
 * Compute the highest play_count across an album's tracklist.
 */
export function getMaxAlbumPlayCount(
  tracks: ReadonlyArray<{ play_count?: unknown }> | null | undefined,
): number {
  if (!Array.isArray(tracks) || tracks.length === 0) return 0
  let max = 0
  for (const track of tracks) {
    const count = normalizePlayCount(track?.play_count)
    if (count > max) max = count
  }
  return max
}

/**
 * Map a track's play_count into [0, totalBars] relative to the album's peak track.
 * Uses a minimum denominator floor so brand-new tracks do not look maxed at 1 play.
 */
export function computeTrackHeatLevel(
  playCount: unknown,
  albumMaxPlayCount: number,
  totalBars = 5,
): number {
  const count = normalizePlayCount(playCount)
  if (count <= 0 || totalBars <= 0) return 0
  const baseline = Math.max(normalizePlayCount(albumMaxPlayCount), 20)
  const ratio = Math.min(1, Math.sqrt(count / baseline))
  return Math.max(1, Math.min(totalBars, Math.round(ratio * totalBars)))
}

export function formatTrackPlayCountLabel(playCount: unknown): string {
  const count = normalizePlayCount(playCount)
  return `播放 ${count.toLocaleString('en-US')} 次`
}
