import { ref, type Ref } from 'vue'
import { apiRequestResult } from '@/api/client'
import type { Post } from '@/types'

export interface UseBlogPostModerationOptions {
  post: Ref<Post | null>
  isAuthenticated: () => boolean
  authHeaders: () => Record<string, string>
  postReportsUrl: (id: string) => string
  postAppealsUrl: (id: string) => string
}

export function useBlogPostModeration(options: UseBlogPostModerationOptions) {
  const { post, isAuthenticated, authHeaders, postReportsUrl, postAppealsUrl } = options

  const reportOpen = ref(false)
  const reportReason = ref('spam')
  const reportNote = ref('')
  const reportLoading = ref(false)
  const reportMessage = ref('')

  const appealOpen = ref(false)
  const appealReason = ref('')
  const appealLoading = ref(false)
  const appealMessage = ref('')
  const appealError = ref('')

  async function reportPost() {
    if (!post.value || !isAuthenticated() || reportLoading.value) return
    reportLoading.value = true
    reportMessage.value = ''
    try {
      const response = await apiRequestResult(postReportsUrl(post.value.id), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ reason: reportReason.value, note: reportNote.value.trim() }),
      })
      if (!response.ok) {
        reportMessage.value = response.error?.message || '举报失败'
        return
      }
      reportOpen.value = false
      reportNote.value = ''
      reportMessage.value = '举报已提交，感谢你的反馈'
    } finally {
      reportLoading.value = false
    }
  }

  async function submitAppeal() {
    if (!post.value || !isAuthenticated() || appealLoading.value) return
    const reason = appealReason.value.trim()
    if (!reason) return
    appealLoading.value = true
    appealMessage.value = ''
    appealError.value = ''
    try {
      const response = await apiRequestResult(postAppealsUrl(post.value.id), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ reason }),
      })
      if (!response.ok) {
        if (response.status === 409) {
          appealOpen.value = false
          appealMessage.value = '已提交过申诉，请等待处理'
          return
        }
        appealError.value = response.error?.message || '提交申诉失败，请重试'
        return
      }
      appealOpen.value = false
      appealReason.value = ''
      appealMessage.value = '申诉已提交，请等待处理'
    } finally {
      appealLoading.value = false
    }
  }

  return {
    reportOpen,
    reportReason,
    reportNote,
    reportLoading,
    reportMessage,
    appealOpen,
    appealReason,
    appealLoading,
    appealMessage,
    appealError,
    reportPost,
    submitAppeal,
  }
}
