import { describe, expect, it } from 'vitest'

import { actionsForKind, commonActions, moderationTargetLink, planSweep, shouldIgnoreShortcut } from '@/utils/moderationQueue'

describe('moderationQueue', () => {
  it('offers only the actions each kind supports', () => {
    expect(actionsForKind('dm')).toEqual(['uphold', 'reject'])
    expect(actionsForKind('comment')).toContain('remove')
    expect(actionsForKind('forum')).not.toContain('remove')
    expect(actionsForKind('unknown')).toEqual([])
  })

  it('derives an original-content link only when possible', () => {
    expect(moderationTargetLink({ kind: 'forum', target_type: 'topic', target_id: 't1' })).toBe('/forum/topic/t1')
    expect(moderationTargetLink({ kind: 'blog_post', target_type: 'post', target_id: 'p1' })).toBe('/posts/post/p1')
    expect(moderationTargetLink({ kind: 'content', target_type: 'video', target_id: 'v1' })).toBe('/videos/watch/v1')
    expect(moderationTargetLink({ kind: 'forum', target_type: 'reply', target_id: 'r1' })).toBe('')
    expect(moderationTargetLink({ kind: 'dm', target_type: 'message', target_id: 'm1' })).toBe('')
  })

  it('ignores shortcuts typed into form fields', () => {
    expect(shouldIgnoreShortcut(document.createElement('input'))).toBe(true)
    expect(shouldIgnoreShortcut(document.createElement('div'))).toBe(false)
  })
})

describe('moderationQueue new kinds', () => {
  it('supports short notes with hide and movie reviews with uphold or reject', () => {
    expect(actionsForKind('short_note')).toEqual(['uphold', 'reject', 'hide'])
    expect(actionsForKind('movie_review')).toEqual(['uphold', 'reject'])
  })
})

describe('moderationQueue auto_flag', () => {
  it('offers uphold or reject and links to forum topics and posts', () => {
    expect(actionsForKind('auto_flag')).toEqual(['uphold', 'reject'])
    expect(moderationTargetLink({ kind: 'auto_flag', target_type: 'topic', target_id: 't1' })).toBe('/forum/topic/t1')
    expect(moderationTargetLink({ kind: 'auto_flag', target_type: 'post', target_id: 'p1' })).toBe('/posts/post/p1')
    expect(moderationTargetLink({ kind: 'auto_flag', target_type: 'dm_message', target_id: 'm1' })).toBe('')
  })
})

describe('moderationQueue batch helpers', () => {
  it('commonActions keeps only what every selected kind supports', () => {
    expect(commonActions([])).toEqual([])
    expect(commonActions([{ kind: 'forum' }, { kind: 'comment' }])).toEqual(['uphold', 'reject', 'hide'])
    expect(commonActions([{ kind: 'forum' }, { kind: 'dm' }])).toEqual(['uphold', 'reject'])
  })

  it('planSweep takes only recent reported items and picks hide when the kind supports it', () => {
    const now = Date.parse('2027-02-01T12:00:00Z')
    const at = (hours: number) => new Date(now - hours * 3600_000).toISOString()
    const base = { target_type: 't', title: '', excerpt: '' }
    const plan = planSweep([
      { ...base, kind: 'forum', target_id: '1', created_at: at(1), report_kind: 'forum', report_id: 'a' },
      { ...base, kind: 'content', target_id: '2', created_at: at(2), report_kind: 'content', report_id: 'b' },
      { ...base, kind: 'forum', target_id: '3', created_at: at(30), report_kind: 'forum', report_id: 'c' },
      { ...base, kind: 'forum', target_id: '4', created_at: at(1) },
    ], now)
    expect(plan).toEqual({ hide: [{ kind: 'forum', report_id: 'a' }], uphold: [{ kind: 'content', report_id: 'b' }] })
  })
})
