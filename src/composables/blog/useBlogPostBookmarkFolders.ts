import { ref, type Ref } from 'vue'
import { apiRequestResult } from '@/api/client'
import type { Post } from '@/types'

export interface UseBlogPostBookmarkFoldersOptions {
  apiUrl: string
  post: Ref<Post | null>
  bookmarked: Ref<boolean>
  isAuthenticated: () => boolean
  authHeaders: () => Record<string, string>
  markBookmarked: (postId: string) => void
}

export function useBlogPostBookmarkFolders(options: UseBlogPostBookmarkFoldersOptions) {
  const { apiUrl, post, bookmarked, isAuthenticated, authHeaders, markBookmarked } = options

  const bookmarkFolders = ref<Array<{ id: string; name: string }>>([])
  const bookmarkFoldersLoading = ref(false)
  const newBookmarkFolderName = ref('')
  const creatingBookmarkFolder = ref(false)
  const bookmarkFolderError = ref('')

  async function loadBookmarkFolders() {
    if (!isAuthenticated() || bookmarkFoldersLoading.value) return
    bookmarkFolderError.value = ''
    bookmarkFoldersLoading.value = true
    try {
      const response = await apiRequestResult(`${apiUrl}/blog/bookmark-folders`, { headers: authHeaders() })
      if (response.ok) {
        const payload = response.data as { data?: Array<{ id: string; name: string }> }
        bookmarkFolders.value = payload.data || []
      } else {
        bookmarkFolderError.value = response.error?.message || '收藏夹加载失败，请重试'
      }
    } catch {
      bookmarkFolderError.value = '收藏夹加载失败，请重试'
    } finally {
      bookmarkFoldersLoading.value = false
    }
  }

  async function addBookmark(folderId: string) {
    if (!post.value) return false
    try {
      const response = await apiRequestResult(`${apiUrl}/blog/bookmarks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ content_id: post.value.id, bookmark_folder_id: folderId }),
      })
      if (!response.ok) {
        bookmarkFolderError.value = response.error?.message || '收藏失败，请重试'
        return false
      }
      markBookmarked(post.value.id)
      bookmarked.value = true
      return true
    } catch {
      bookmarkFolderError.value = '收藏失败，请重试'
      return false
    }
  }

  async function createBookmarkFolder(close: () => void) {
    const name = newBookmarkFolderName.value.trim()
    if (!name || creatingBookmarkFolder.value) return
    bookmarkFolderError.value = ''
    creatingBookmarkFolder.value = true
    try {
      const response = await apiRequestResult(`${apiUrl}/blog/bookmark-folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ name }),
      })
      const payload = response.data as { data?: { id: string; name: string } }
      if (!response.ok || !payload.data) {
        bookmarkFolderError.value = response.error?.message || '收藏夹创建失败，请重试'
        return
      }

      bookmarkFolders.value = [...bookmarkFolders.value, payload.data]
      newBookmarkFolderName.value = ''
      if (await addBookmark(payload.data.id)) {
        close()
      } else {
        bookmarkFolderError.value = '收藏夹已创建，但文章收藏失败，请重试'
      }
    } catch {
      bookmarkFolderError.value = '收藏夹创建失败，请重试'
    } finally {
      creatingBookmarkFolder.value = false
    }
  }

  return {
    bookmarkFolders,
    bookmarkFoldersLoading,
    newBookmarkFolderName,
    creatingBookmarkFolder,
    bookmarkFolderError,
    loadBookmarkFolders,
    addBookmark,
    createBookmarkFolder,
  }
}
