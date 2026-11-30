// Static artwork index; automatically shown only in the authenticated owner/admin view.
// Existing local artwork always wins. No third-party metadata API is used.
import { useAuthStore } from '@/stores/auth'
import index from './referenceCoverIndex.json'

type Entry = { file: string; tmdb: number }
const entries: Record<string, Entry> = index

export function useReferenceCovers() {
  const auth = useAuthStore()
  function url(id: string | undefined, local: string | undefined) {
    if (local || !id || !auth.isAuthenticated || !['owner', 'admin'].includes(auth.user?.role || '')) return ''
    const row = entries[id]
    return row && /^[A-Za-z0-9_-]+\.(?:jpg|jpeg|png)$/.test(row.file)
      ? 'https://image.tmdb.org/t/p/w342/' + row.file : ''
  }
  return { url }
}
