import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadFeedMembershipIds, loadReadingListFeedItemIds, loadStarredFeedItemIds, loadUnreadFeedItemCount } from '@/api/feedMembership'

afterEach(() => vi.restoreAllMocks())

describe('feed membership API', () => {
  it('loads batched membership ids from /feed/membership-ids', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      data: {
        starred_item_ids: ['star-1'],
        reading_list_post_ids: ['post-1'],
        reading_list_item_ids: ['item-1'],
        bookmarked_post_ids: ['bm-1'],
      },
    }), { status: 200 }))

    await expect(loadFeedMembershipIds('/api/v1', 'token')).resolves.toEqual({
      starred_item_ids: ['star-1'],
      reading_list_post_ids: ['post-1'],
      reading_list_item_ids: ['item-1'],
      bookmarked_post_ids: ['bm-1'],
    })
  })

  it('loads the external unread count', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: [], meta: { total: 4 } }), { status: 200 }))

    await expect(loadUnreadFeedItemCount('/api/v1', 'token')).resolves.toBe(4)
  })

  it('loads starred feed item ids', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ items: [{ id: 'one' }, { id: 'two' }] }), { status: 200 }))

    await expect(loadStarredFeedItemIds('/api/v1', 'token')).resolves.toEqual(['one', 'two'])
  })

  it('loads paginated reading-list ids', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      data: [{ target_id: 'one' }, { feed_item_id: 'two' }],
      meta: { total: 2 },
    }), { status: 200 }))

    await expect(loadReadingListFeedItemIds('/api/v1', 'token')).resolves.toEqual(['one', 'two'])
  })
})
