import type {
  OracleProfile,
  OracleReview,
  OracleDossier,
  OracleQuestion,
  OracleFavoritePlate,
} from '@/api/oracle'

// Immutable mapping from the audited 13-character legacy atlas.
const legacyAtlas: Record<string, string> = {
  ren: 'o:p6uj3n0aze',
  nv: 'o:sbjf4foazl',
  zi: 'o:r79attbhro',
  mu: 'o:47ioadp9wd',
  kou: 'o:4ytix1aozf',
  ri: 'o:p8w7ujqanz',
  yue: 'o:0wfbo7ml5k',
  shan: 'o:o63zqxohsa',
  shui: 'o:08fa78pdp8',
  mu_tree: 'o:j29igjvgwl',
  niu: 'o:66iowpdbuc',
  cong: 'o:fd2xhqwsjk',
  bi: 'o:d15m8dd17h',
}
const idPattern = /^[ohu]:[A-Za-z0-9_:.+/-]{1,138}$/
const plateIdPattern = /^[A-Za-z0-9_:.+/-]{1,120}$/
const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null)
const list = (v: unknown) => {
  if (!Array.isArray(v) || v.length > 40000 || v.some((x) => typeof x !== 'string' || !idPattern.test(x)))
    throw Error('备份条目编号无效')
  return [...new Set(v as string[])]
}

export const emptyProfile = (): OracleProfile => ({
  format: 'oraclegraph-study-v2',
  learned: [],
  favorites: [],
  favorite_plates: [],
  favorited_at: {},
  notes: {},
  reviews: {},
  dossiers: {},
  meta: {},
})

export function parseProfile(value: unknown): OracleProfile {
  const v = record(value)
  if (!['oraclegraph-study-v1', 'oraclegraph-study-v2'].includes(String(v.format)))
    throw Error('不支持的学习档案格式')
  const p = emptyProfile()
  p.learned = list(v.learned)
  p.favorites = list(v.favorites)
  if (typeof v.legacy === 'string' && v.legacy.length <= 100000) {
    try {
      const old = record(JSON.parse(v.legacy))
      for (const key of ['learned', 'favorites'] as const) {
        if (Array.isArray(old[key]))
          for (const slug of old[key] as unknown[]) {
            if (typeof slug === 'string' && Object.hasOwn(legacyAtlas, slug)) {
              const id = legacyAtlas[slug]
              if (!p[key].includes(id)) p[key].push(id)
            }
          }
      }
    } catch {
      /* malformed optional legacy metadata cannot overwrite the primary records */
    }
  }

  for (const [id, n] of Object.entries(record(v.notes))) {
    if (!idPattern.test(id) || text(n, 1000) === null) throw Error('笔记格式无效')
    p.notes[id] = n as string
  }
  for (const [id, val] of Object.entries(record(v.reviews))) {
    const r = record(val)
    const q = record(r.question)
    const times = ['attempts', 'errors', 'streak', 'last', 'due']
    if (
      !idPattern.test(id) ||
      q.id !== id ||
      !text(q.reference, 64) ||
      !Array.isArray(q.options) ||
      q.options.length < 2 ||
      q.options.length > 8 ||
      !q.options.every((x) => text(x, 64) !== null) ||
      !q.options.includes(q.reference) ||
      new Set(q.options).size !== q.options.length ||
      !times.every((k) => Number.isSafeInteger(r[k]) && Number(r[k]) >= 0) ||
      Number(r.errors) > Number(r.attempts) ||
      Number(r.streak) > Number(r.attempts) ||
      Number(r.attempts) < 1 ||
      Number(r.attempts) > 1000000 ||
      Number(r.last) > Date.now() + 86400000 ||
      Number(r.due) > Number(r.last) + 61 * 86400000
    )
      throw Error('复习记录格式无效')
    // Ignore imported image URLs; reconstruct exclusively from indexed IDs.
    p.reviews[id] = {
      question: {
        id,
        reference: q.reference as string,
        options: q.options as string[],
        origin: q.origin === 'hust' ? 'hust' : 'obimd',
      },
      attempts: Number(r.attempts),
      errors: Number(r.errors),
      streak: Number(r.streak),
      last: Number(r.last),
      due: Number(r.due),
    }
  }
  for (const [id, val] of Object.entries(record(v.dossiers))) {
    const d = record(val)
    if (
      !idPattern.test(id) ||
      !['pending', 'investigating', 'rejected'].includes(String(d.state)) ||
      text(d.claim, 1500) === null ||
      !Array.isArray(d.evidence) ||
      d.evidence.length > 100
    )
      throw Error('研究档案格式无效')
    const evidence = d.evidence.map((x) => {
      const e = record(x)
      if (
        typeof e.id !== 'string' ||
        !idPattern.test(e.id) ||
        !Number.isSafeInteger(e.n) ||
        Number(e.n) < 0 ||
        Number(e.n) > 300000 ||
        text(e.source, 200) === null ||
        text(e.note, 1000) === null ||
        !['neutral', 'support', 'counter'].includes(String(e.kind))
      )
        throw Error('证据记录格式无效')
      return {
        id: e.id,
        n: Number(e.n),
        source: e.source as string,
        note: e.note as string,
        kind: e.kind as 'neutral' | 'support' | 'counter',
      }
    })
    p.dossiers[id] = {
      state: d.state as OracleDossier['state'],
      claim: d.claim as string,
      evidence,
    }
  }
  for (const [id, val] of Object.entries(record(v.meta))) {
    const name = text(record(val).display, 80)
    if (idPattern.test(id) && name !== null) p.meta[id] = { display: name }
  }
  const favAt: Record<string, number> = {}
  const maxTime = Date.now() + 86400000
  for (const [id, ts] of Object.entries(record(v.favorited_at))) {
    if (idPattern.test(id) && Number.isSafeInteger(ts) && Number(ts) > 0 && Number(ts) <= maxTime) {
      favAt[id] = Number(ts)
    }
  }
  p.favorited_at = favAt

  const plates: OracleFavoritePlate[] = []
  const seenPlates = new Set<string>()
  if (Array.isArray(v.favorite_plates)) {
    for (const rawPlate of v.favorite_plates.slice(0, 5000)) {
      const item = record(rawPlate)
      const document_id = text(item.document_id, 120)
      const rubbing_name = text(item.rubbing_name, 64)
      const favTime = item.favorited_at
      if (
        !document_id ||
        !plateIdPattern.test(document_id) ||
        !rubbing_name ||
        seenPlates.has(document_id)
      )
        continue
      const entry_id =
        typeof item.entry_id === 'string' && idPattern.test(item.entry_id) ? item.entry_id : undefined
      const sample_ordinal =
        Number.isSafeInteger(item.sample_ordinal) && Number(item.sample_ordinal) >= 0 && Number(item.sample_ordinal) <= 300000
          ? Number(item.sample_ordinal)
          : undefined
      const preview_gloss = text(item.preview_gloss, 120) ?? undefined
      const favorited_at =
        Number.isSafeInteger(favTime) && Number(favTime) > 0 && Number(favTime) <= maxTime
          ? Number(favTime)
          : 0
      seenPlates.add(document_id)
      plates.push({ document_id, rubbing_name, entry_id, sample_ordinal, preview_gloss, favorited_at })
    }
  }
  p.favorite_plates = plates
  return p
}

export function mergeProfile(local: OracleProfile, imported: OracleProfile) {
  const out = parseProfile(local)
  out.learned = [...new Set([...local.learned, ...imported.learned])]
  out.favorites = [...new Set([...local.favorites, ...imported.favorites])]
  out.notes = { ...imported.notes, ...local.notes }
  out.dossiers = { ...imported.dossiers, ...local.dossiers }
  out.meta = { ...imported.meta, ...local.meta }

  const mergedFavAt: Record<string, number> = { ...(imported.favorited_at || {}) }
  for (const [id, ts] of Object.entries(local.favorited_at || {})) {
    const prev = mergedFavAt[id]
    mergedFavAt[id] = prev ? Math.min(prev, ts) : ts
  }
  out.favorited_at = mergedFavAt

  const plateMap = new Map<string, OracleFavoritePlate>()
  for (const pl of [...(imported.favorite_plates || []), ...(local.favorite_plates || [])]) {
    const prev = plateMap.get(pl.document_id)
    if (!prev) {
      plateMap.set(pl.document_id, { ...pl })
    } else if (!prev.favorited_at && pl.favorited_at) {
      plateMap.set(pl.document_id, { ...pl })
    }
  }
  out.favorite_plates = [...plateMap.values()]

  for (const [id, r] of Object.entries(imported.reviews)) {
    const old = out.reviews[id]
    if (!old || (r.last > old.last && r.attempts >= old.attempts) || (r.last === old.last && r.attempts > old.attempts))
      out.reviews[id] = r
  }
  return out
}

export function toggleFavoriteEntry(
  p: OracleProfile,
  item: { id: string; display: string },
  now = Date.now(),
): boolean {
  const exists = p.favorites.includes(item.id)
  if (!p.favorited_at) p.favorited_at = {}
  if (exists) {
    p.favorites = p.favorites.filter((id) => id !== item.id)
    delete p.favorited_at[item.id]
    return false
  }
  p.favorites = [...p.favorites, item.id]
  p.favorited_at[item.id] = now
  p.meta[item.id] = { display: item.display }
  return true
}

export function toggleFavoritePlate(
  p: OracleProfile,
  plate: {
    document_id: string
    rubbing_name: string
    entry_id?: string
    sample_ordinal?: number
    preview_gloss?: string
  },
  now = Date.now(),
): boolean {
  if (!p.favorite_plates) p.favorite_plates = []
  const exists = p.favorite_plates.some((x) => x.document_id === plate.document_id)
  if (exists) {
    p.favorite_plates = p.favorite_plates.filter((x) => x.document_id !== plate.document_id)
    return false
  }
  p.favorite_plates = [
    ...p.favorite_plates,
    {
      document_id: plate.document_id,
      rubbing_name: plate.rubbing_name,
      entry_id: plate.entry_id || undefined,
      sample_ordinal: plate.sample_ordinal,
      preview_gloss: plate.preview_gloss?.slice(0, 120) || undefined,
      favorited_at: now,
    },
  ]
  return true
}

export function formatFavoriteTime(ts?: number): string {
  if (!ts || ts <= 0) return '时间未记录'
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function parsePlateNumber(name: string): number {
  const m = name.match(/(\d+)/)
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER
}

export function nextReview(
  question: OracleQuestion,
  old: OracleReview | undefined,
  correct: boolean,
  now = Date.now(),
): OracleReview {
  const streak = correct ? (old?.streak || 0) + 1 : 0
  return {
    question: {
      id: question.id,
      reference: question.reference,
      options: [...question.options],
      origin: question.origin,
    },
    attempts: (old?.attempts || 0) + 1,
    errors: (old?.errors || 0) + (correct ? 0 : 1),
    streak,
    last: now,
    due: now + (correct ? [1, 3, 7, 14, 30, 60][Math.min(streak - 1, 5)] * 86400000 : 600000),
  }
}
