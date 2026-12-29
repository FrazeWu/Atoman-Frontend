import { ref, type ComputedRef, type Ref } from 'vue'
import { apiRequestResult } from '@/api/client'
import type { Post } from '@/types'

export interface UseBlogPostRatingAndShareOptions {
  post: Ref<Post | null>
  postId: ComputedRef<string>
  requireLogin: () => boolean
  authHeaders: () => Record<string, string>
  postRatingUrl: (id: string) => string
  getLoadSequence: () => number
}

function ratingFailureMessage(error?: { code?: string; message?: string }) {
  const message = error?.message?.trim()
  if (message && error?.code !== 'system.internal_error') return message
  return '评分未保存，请重试'
}

export function useBlogPostRatingAndShare(options: UseBlogPostRatingAndShareOptions) {
  const { post, postId, requireLogin, authHeaders, postRatingUrl, getLoadSequence } = options

  const ratingLoading = ref(false)
  const ratingError = ref('')
  const shareToastVisible = ref(false)
  const shareToastMessage = ref('')
  const shareToastType = ref<'success' | 'warning'>('success')

  let ratingOperationSequence = 0

  function resetRatingState() {
    ratingOperationSequence += 1
    ratingLoading.value = false
    ratingError.value = ''
  }

  async function ratePost(score: number) {
    if (!post.value || !requireLogin() || ratingLoading.value) return
    const requestedId = post.value.id
    const sequence = getLoadSequence()
    const operation = ++ratingOperationSequence
    ratingError.value = ''
    ratingLoading.value = true
    try {
      const response = await apiRequestResult(postRatingUrl(requestedId), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ score }),
      })
      if (sequence !== getLoadSequence() || operation !== ratingOperationSequence || postId.value !== requestedId) return
      if (!response.ok) {
        ratingError.value = ratingFailureMessage(response.error)
        return
      }
      const payload = await Promise.resolve(response.data)
      const summary = payload.data || payload
      post.value.rating_score = Number(summary.rating_score ?? post.value.rating_score ?? 0)
      post.value.rating_count = Number(summary.rating_count ?? post.value.rating_count ?? 0)
      post.value.viewer_rating = Number(summary.viewer_rating ?? score)
    } catch (error) {
      if (sequence === getLoadSequence() && operation === ratingOperationSequence) {
        ratingError.value = ratingFailureMessage(error as { code?: string; message?: string })
      }
    } finally {
      if (sequence === getLoadSequence() && operation === ratingOperationSequence) ratingLoading.value = false
    }
  }

  async function clearPostRating() {
    if (!post.value || !requireLogin() || ratingLoading.value) return
    const requestedId = post.value.id
    const sequence = getLoadSequence()
    const operation = ++ratingOperationSequence
    ratingError.value = ''
    ratingLoading.value = true
    try {
      const response = await apiRequestResult(postRatingUrl(requestedId), {
        method: 'DELETE',
        headers: authHeaders(),
      })
      if (sequence !== getLoadSequence() || operation !== ratingOperationSequence || postId.value !== requestedId) return
      if (!response.ok) {
        ratingError.value = '评分未清除，请重试'
        return
      }
      const payload = await Promise.resolve(response.data)
      const summary = payload.data || payload
      post.value.rating_score = Number(summary.rating_score ?? 0)
      post.value.rating_count = Number(summary.rating_count ?? 0)
      post.value.viewer_rating = undefined
    } catch {
      if (sequence === getLoadSequence() && operation === ratingOperationSequence) ratingError.value = '评分未清除，请重试'
    } finally {
      if (sequence === getLoadSequence() && operation === ratingOperationSequence) ratingLoading.value = false
    }
  }

  function showShareFeedback(message: string, type: 'success' | 'warning' = 'success') {
    shareToastVisible.value = false
    shareToastMessage.value = message
    shareToastType.value = type
    window.setTimeout(() => { shareToastVisible.value = true }, 0)
  }

  async function sharePost() {
    if (!post.value) return
    const url = `${window.location.origin}/posts/post/${encodeURIComponent(post.value.id)}`
    const share = navigator.share?.bind(navigator)
    if (share) {
      try {
        await share({ title: post.value.title || document.title, text: post.value.summary || '', url })
        showShareFeedback('已分享')
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(url)
      showShareFeedback('链接已复制')
    } catch {
      showShareFeedback('分享失败，请手动复制链接', 'warning')
    }
  }

  return {
    ratingLoading,
    ratingError,
    shareToastVisible,
    shareToastMessage,
    shareToastType,
    resetRatingState,
    ratePost,
    clearPostRating,
    sharePost,
  }
}
