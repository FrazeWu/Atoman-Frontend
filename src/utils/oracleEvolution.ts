import type { OracleEntry } from '@/api/oracle'

export type EvolutionStageKey =
  | 'oracle'
  | 'bronze'
  | 'seal'
  | 'clerical'
  | 'kaishu'
  | 'xingshu'

export interface EvolutionSpecimen {
  v: string
  d: string | string[]
  p?: string
  src?: string
  lic?: 'CC0' | 'CC-BY-4.0' | 'OFL-1.1'
}

export function specimenPaths(spec: EvolutionSpecimen): string[] {
  return Array.isArray(spec.d) ? spec.d : [spec.d]
}

export type CharacterEvolution = Partial<Record<EvolutionStageKey, EvolutionSpecimen[]>>

export interface EvolutionStageMeta {
  key: EvolutionStageKey
  label: string
  periodLabel: string
  license: string
}

export const ORACLE_EVOLUTION_STAGES: readonly EvolutionStageMeta[] = [
  { key: 'oracle', label: '甲骨文', periodLabel: '商代', license: 'CC0 1.0 / CC BY 4.0' },
  { key: 'bronze', label: '金文', periodLabel: '商周', license: 'CC0 1.0' },
  { key: 'seal', label: '小篆', periodLabel: '秦汉', license: 'CC0 1.0' },
  { key: 'clerical', label: '隶书', periodLabel: '秦汉', license: 'CC0 1.0' },
  { key: 'kaishu', label: '正楷', periodLabel: '魏晋至今', license: 'SIL OFL 1.1' },
  { key: 'xingshu', label: '行书', periodLabel: '魏晋至今', license: 'SIL OFL 1.1' },
]

const shardCache = new Map<string, Promise<Record<string, CharacterEvolution>>>()

export function clearEvolutionCache(): void {
  shardCache.clear()
}

export function evolutionBaseUrl(): string {
  const explicit = (import.meta.env.VITE_ORACLE_EVOLUTION_BASE_URL as string | undefined)?.trim()
  if (explicit) return explicit.replace(/\/+$/, '')
  const r2 = ((import.meta.env.VITE_R2_PUBLIC_BASE_URL as string | undefined) || 'https://assets.atoman.org')
    .trim()
    .replace(/\/+$/, '')
  return `${r2}/oracle/evolution/v2`
}

export function evolutionBucket(char: string): string {
  const trimmed = char.trim()
  const cp = trimmed.codePointAt(0) ?? 0
  return (cp & 0xff).toString(16).padStart(2, '0')
}

export function isSingleHanzi(char: string): boolean {
  const trimmed = char.trim()
  const codepoints = Array.from(trimmed)
  if (codepoints.length !== 1) return false
  const cp = codepoints[0].codePointAt(0) ?? 0
  return (
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x20000 && cp <= 0x2ebef) ||
    (cp >= 0x30000 && cp <= 0x323af)
  )
}

export function resolveEvolutionCandidates(
  entry: Pick<OracleEntry, 'display' | 'references' | 'status'> | null | undefined,
): string[] {
  if (!entry) return []
  if (
    entry.status === 'no_reference' ||
    entry.status === 'dataset_undeciphered' ||
    entry.status === 'unlabeled'
  ) {
    return []
  }
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of [entry.display, ...(entry.references || [])]) {
    const trimmed = (raw || '').trim()
    if (!isSingleHanzi(trimmed) || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
  }
  return out
}

export async function loadCharacterEvolution(
  char: string,
  fetcher: typeof fetch = fetch,
): Promise<CharacterEvolution | null> {
  const trimmed = char.trim()
  if (!isSingleHanzi(trimmed)) return null
  const bucket = evolutionBucket(trimmed)
  const url = `${evolutionBaseUrl()}/b/${bucket}.json`

  let pending = shardCache.get(url)
  if (!pending) {
    pending = (async () => {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 12000)
      try {
        const res = await fetcher(url, { signal: controller.signal })
        if (!res.ok) {
          throw new Error(`evolution shard load failed: ${res.status}`)
        }
        return (await res.json()) as Record<string, CharacterEvolution>
      } finally {
        clearTimeout(timer)
      }
    })()
    pending.catch(() => {
      if (shardCache.get(url) === pending) {
        shardCache.delete(url)
      }
    })
    shardCache.set(url, pending)
  }

  const shard = await pending
  return shard[trimmed] ?? null
}

export function specimenSourceText(spec: EvolutionSpecimen | undefined): string {
  if (!spec) return ''
  return [spec.p, spec.src].filter(Boolean).join(' · ')
}
