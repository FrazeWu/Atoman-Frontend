import { ref, type Ref } from 'vue'
import { apiRequestResult } from '@/api/client'
import type { Post } from '@/types'

export interface UseBlogPostPublicTagsOptions {
  post: Ref<Post | null>
  isAuthenticated: () => boolean
  authHeaders: () => Record<string, string>
  postPublicTagsUrl: (id: string) => string
  postPublicTagUrl: (postId: string, tagId: string) => string
}

export function useBlogPostPublicTags(options: UseBlogPostPublicTagsOptions) {
  const { post, isAuthenticated, authHeaders, postPublicTagsUrl, postPublicTagUrl } = options

  const publicTagInput = ref('')
  const publicTagLoading = ref(false)
  const publicTagError = ref('')
  const showAddTagInput = ref(false)

  async function loadPublicTags(id: string) {
    const response = await apiRequestResult(postPublicTagsUrl(id), { headers: authHeaders() })
    if (!response.ok) return
    const payload = await Promise.resolve(response.data)
    const tagList = Array.isArray(payload) ? payload : (Array.isArray(payload?.data) ? payload.data : [])
    if (post.value && id === post.value.id) post.value.public_tags = tagList as Post['public_tags']
  }

  async function addPublicTag() {
    if (!post.value || !isAuthenticated() || publicTagLoading.value) return
    const name = publicTagInput.value.trim()
    if (!name) return
    publicTagLoading.value = true
    publicTagError.value = ''
    try {
      const response = await apiRequestResult(postPublicTagsUrl(post.value.id), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ name }),
      })
      if (!response.ok) {
        publicTagError.value = response.error?.message || '添加标签失败'
        return
      }
      publicTagInput.value = ''
      await loadPublicTags(post.value.id)
    } finally {
      publicTagLoading.value = false
    }
  }

  async function removePublicTag(tag: NonNullable<Post['public_tags']>[number]) {
    if (!post.value || !isAuthenticated() || publicTagLoading.value) return
    publicTagLoading.value = true
    publicTagError.value = ''
    try {
      const response = await apiRequestResult(postPublicTagUrl(post.value.id, tag.id), {
        method: 'DELETE',
        headers: authHeaders(),
      })
      if (!response.ok) {
        publicTagError.value = response.error?.message || '移除标签失败'
        return
      }
      await loadPublicTags(post.value.id)
    } finally {
      publicTagLoading.value = false
    }
  }

  async function handleAddTagSubmit() {
    await addPublicTag()
    if (!publicTagError.value) {
      showAddTagInput.value = false
    }
  }

  return {
    publicTagInput,
    publicTagLoading,
    publicTagError,
    showAddTagInput,
    loadPublicTags,
    addPublicTag,
    removePublicTag,
    handleAddTagSubmit,
  }
}
