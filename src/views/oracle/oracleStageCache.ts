import { oracleGet, type OracleEntry, type OraclePage } from '@/api/oracle'

export type OracleLearnStage = 'intro' | 'essential' | 'frequent'

export const ORACLE_LEARN_STAGES: ReadonlyArray<{
  value: OracleLearnStage
  label: string
  shortLabel: string
  size: number
}> = [
  { value: 'intro', label: '入门 · 13', shortLabel: '入门', size: 13 },
  { value: 'essential', label: '核心 · 120', shortLabel: '核心', size: 120 },
  { value: 'frequent', label: '常用 · 500', shortLabel: '常用', size: 500 },
]

const FETCH_LIMIT = 60
const FETCH_CONCURRENCY = 3
const stageEntriesCache = new Map<OracleLearnStage, OracleEntry[]>()

export function normalizeLearnStage(raw: unknown): OracleLearnStage {
  const s = typeof raw === 'string' ? raw : ''
  if (s === 'essential' || s === 'frequent') return s
  return 'intro'
}

export function getCachedOracleStage(stage: OracleLearnStage): OracleEntry[] | undefined {
  return stageEntriesCache.get(stage)
}

export function clearOracleStageCache(): void {
  stageEntriesCache.clear()
}

export async function fetchOracleStageEntries(
  targetStage: OracleLearnStage,
  signal: AbortSignal,
  force = false,
): Promise<OracleEntry[]> {
  if (!force && stageEntriesCache.has(targetStage)) {
    return stageEntriesCache.get(targetStage) ?? []
  }

  const first = await oracleGet<OraclePage<OracleEntry>>(
    '/entries',
    { stage: targetStage, page: 1, limit: FETCH_LIMIT },
    signal,
  )
  const expectedPages = Math.max(1, Math.ceil(first.total / FETCH_LIMIT))
  const collected: OracleEntry[] = [...first.items]

  if (expectedPages > 1) {
    const restPages = Array.from({ length: expectedPages - 1 }, (_, i) => i + 2)
    for (let i = 0; i < restPages.length; i += FETCH_CONCURRENCY) {
      const batch = restPages.slice(i, i + FETCH_CONCURRENCY)
      const results = await Promise.all(
        batch.map((p) =>
          oracleGet<OraclePage<OracleEntry>>(
            '/entries',
            { stage: targetStage, page: p, limit: FETCH_LIMIT },
            signal,
          ),
        ),
      )
      for (const res of results) {
        collected.push(...res.items)
      }
    }
  }

  if (!signal.aborted) {
    stageEntriesCache.set(targetStage, collected)
  }
  return collected
}
