// Static artwork index; automatically shown to every visitor.
// Existing local artwork always wins. No third-party metadata API is used.
import index from './referenceCoverIndex.json'

type Entry = { file: string; tmdb: number }
const entries: Record<string, Entry> = index

export function useReferenceCovers() {
  function url(id: string | undefined, local: string | undefined) {
    if (local || !id) return ''
    const row = entries[id]
    return row && /^[A-Za-z0-9_-]+\.(?:jpg|jpeg|png)$/.test(row.file)
      ? 'https://image.tmdb.org/t/p/w342/' + row.file : ''
  }
  return { url }
}
