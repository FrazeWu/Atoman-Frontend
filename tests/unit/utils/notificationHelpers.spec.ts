import { describe, expect, it } from 'vitest'
import {
  formatNotificationBody,
  formatNotificationTime,
  formatNotificationTitle,
  notificationActionType,
  notificationSourceLabel,
  notificationTargetPath,
} from '@/utils/notificationHelpers'
import type { Notification } from '@/types'

const baseNotification: Notification = {
  id: 'notif-base',
  recipient_id: 'user-1',
  actor_id: 'actor-1',
  actor: {
    uuid: 'actor-1',
    username: 'bob',
    display_name: '鲍勃',
    roles: [],
  },
  latest_actor: null,
  type: 'comment_reply',
  category: 'reply',
  reason: '测试通知',
  source_type: 'comment',
  source_id: '123',
  actor_count: 1,
  meta: {},
  created_at: new Date().toISOString(),
}

describe('notificationHelpers', () => {
  describe('notificationActionType', () => {
    it('identifies like types', () => {
      expect(notificationActionType({ ...baseNotification, type: 'comment_like', category: 'like' })).toBe('like')
      expect(notificationActionType({ ...baseNotification, type: 'forum_like', category: 'interaction' })).toBe('like')
    })

    it('identifies reply types', () => {
      expect(notificationActionType({ ...baseNotification, type: 'comment_reply', category: 'reply' })).toBe('reply')
      expect(notificationActionType({ ...baseNotification, type: 'forum_reply', category: 'interaction' })).toBe('reply')
    })

    it('identifies mention types', () => {
      expect(notificationActionType({ ...baseNotification, type: 'comment_mention', category: 'mention' })).toBe('mention')
      expect(notificationActionType({ ...baseNotification, type: 'content_mention', category: 'mention' })).toBe('mention')
    })

    it('identifies forum types', () => {
      expect(notificationActionType({ ...baseNotification, type: 'forum_topic_comment', category: 'interaction' })).toBe('forum')
      expect(notificationActionType({ ...baseNotification, type: 'forum_follow', category: 'interaction' })).toBe('forum')
    })

    it('identifies collaboration types', () => {
      expect(notificationActionType({ ...baseNotification, type: 'content_published', category: 'collaboration' })).toBe('collaboration')
      expect(notificationActionType({ ...baseNotification, type: 'lyrics_update', source_type: 'music_lyrics', category: 'collaboration' })).toBe('collaboration')
    })

    it('identifies system types', () => {
      expect(notificationActionType({ ...baseNotification, type: 'site_announcement', category: 'system' })).toBe('system')
    })
  })

  describe('formatNotificationTitle', () => {
    it('formats comment like with multiple actors', () => {
      const notif: Notification = {
        ...baseNotification,
        type: 'comment_like',
        category: 'like',
        meta: { like_count: 5 },
      }
      expect(formatNotificationTitle(notif)).toBe('鲍勃 等 5 人赞了你')
    })

    it('formats explicit meta title if provided', () => {
      const notif: Notification = {
        ...baseNotification,
        meta: { title: '自定义标题' },
      }
      expect(formatNotificationTitle(notif)).toBe('自定义标题')
    })
  })

  describe('formatNotificationBody', () => {
    it('returns body or reason as fallback', () => {
      expect(formatNotificationBody({ ...baseNotification, type: 'custom', reason: '特别原因' })).toBe('特别原因')
      expect(formatNotificationBody({ ...baseNotification, type: 'comment_reply' })).toBe('查看回复')
    })
  })

  describe('formatNotificationTime', () => {
    it('handles recent times', () => {
      expect(formatNotificationTime(new Date().toISOString())).toBe('刚刚')
      expect(formatNotificationTime(null)).toBe('刚刚')
      expect(formatNotificationTime('invalid')).toBe('刚刚')
      const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString()
      expect(formatNotificationTime(tenMinsAgo)).toBe('10 分钟前')
      const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000).toISOString()
      expect(formatNotificationTime(twoHoursAgo)).toBe('2 小时前')
    })
  })

  describe('notificationTargetPath', () => {
    it('returns source_url if provided and safe', () => {
      expect(notificationTargetPath({ ...baseNotification, source_url: '/direct/url' })).toBe('/direct/url')
      expect(notificationTargetPath({ ...baseNotification, source_url: 'https://evil.com/phish' })).toBe(null)
      expect(notificationTargetPath({ ...baseNotification, source_url: '//evil.com/phish' })).toBe(null)
      expect(notificationTargetPath({ ...baseNotification, source_url: 'javascript:alert(1)' })).toBe(null)
    })

    it('routes a server mail follow-up to the signed-in mail workspace only', () => {
      const mailReminder: Notification = {
        ...baseNotification,
        type: 'mail_followup',
        source_type: 'mail_followup',
        category: 'system',
        source_url: 'https://example.test/phishing',
        meta: {title: '邮件跟进提醒',body: '需要处理邮件', path: '//evil.example/track'},
      }
      expect(notificationTargetPath(mailReminder)).toBe('/mail')
      expect(formatNotificationTitle(mailReminder)).toBe('邮件跟进提醒')
      expect(formatNotificationBody(mailReminder)).toBe('需要处理邮件')
      expect(notificationActionType(mailReminder)).toBe('system')
    })

    it('resolves site announcement path', () => {
      expect(notificationTargetPath({ ...baseNotification, type: 'site_announcement', meta: { path: '/updates/new' } })).toBe('/updates/new')
    })

    it('resolves forum reply location', () => {
      expect(notificationTargetPath({
        ...baseNotification,
        type: 'forum_reply',
        source_type: 'forum_reply',
        source_id: '99',
        meta: { topic_id: 't-1' },
      })).toBe('/forum/topic/t-1#reply-99')
    })
  })

  describe('debate notifications', () => {
    const debateId = '0192a8e2-636b-7989-8ae5-640d3995a55d'
    const entry = (overrides: Partial<Notification> = {}): Notification => ({
      ...baseNotification,
      type: 'debate_entry',
      category: 'reply',
      source_type: 'debate',
      source_id: debateId,
      meta: {
        debate_id: debateId,
        debate_title: '是否应该禁止短视频',
        count: 1,
        entries: [{ id: 'e1', entry_type: 'claim', snippet: '短视频损害注意力' }],
      },
      ...overrides,
    })

    it('归入讨论动态，而不是系统通知', () => {
      expect(notificationActionType(entry())).toBe('forum')
      expect(notificationActionType({ ...entry(), type: 'debate_challenge', category: 'interaction' })).toBe('forum')
      expect(notificationActionType({ ...entry(), type: 'debate_conclusion', category: 'interaction' })).toBe('forum')
    })

    it('新论点：单条显示发起人，多条显示数量与最新论点摘要', () => {
      expect(formatNotificationTitle(entry())).toBe('鲍勃 提交了新论点')
      const many = entry({
        meta: {
          debate_id: debateId,
          debate_title: '是否应该禁止短视频',
          count: 5,
          entries: [
            { id: 'e1', entry_type: 'claim', snippet: '第一条' },
            { id: 'e5', entry_type: 'rebuttal', snippet: '最新的反驳' },
          ],
        },
      })
      expect(formatNotificationTitle(many)).toBe('5 条新论点')
      expect(formatNotificationBody(many)).toBe('最新的反驳')
      expect(notificationSourceLabel(many)).toBe('是否应该禁止短视频')
    })

    it('质询与结论变化的文案', () => {
      const challenge = entry({ type: 'debate_challenge', category: 'interaction', meta: { debate_id: debateId, debate_title: '辩题' } })
      expect(formatNotificationTitle(challenge)).toBe('鲍勃 质询了你的证据')
      expect(formatNotificationBody(challenge)).toBe('查看质询')
      const yes = entry({ type: 'debate_conclusion', category: 'interaction', actor: null, meta: { debate_id: debateId, direction: 'yes' } })
      const no = entry({ type: 'debate_conclusion', category: 'interaction', actor: null, meta: { debate_id: debateId, direction: 'no' } })
      expect(formatNotificationTitle(yes)).toBe('辩题结论变为支持')
      expect(formatNotificationTitle(no)).toBe('辩题结论变为反对')
    })

    it('三类通知都跳转到辩题详情；缺失或非法的 debate_id 不生成链接', () => {
      for (const type of ['debate_entry', 'debate_challenge', 'debate_conclusion']) {
        expect(notificationTargetPath(entry({ type }))).toBe(`/debate/${debateId}`)
      }
      expect(notificationTargetPath(entry({ meta: {} }))).toBeNull()
      expect(notificationTargetPath(entry({ meta: { debate_id: '../../admin' } }))).toBeNull()
    })
  })
})

describe('moderation appeal result notification', () => {
  const approved: Notification = {
    ...baseNotification,
    type: 'moderation_appeal_result',
    category: 'system',
    meta: { decision: 'approved', title: '短话', note: '复核通过' },
  }

  it('states the decision instead of the content title', () => {
    expect(formatNotificationTitle(approved)).toBe('申诉已通过')
    expect(formatNotificationTitle({ ...approved, meta: { ...approved.meta, decision: 'rejected' } })).toBe('申诉未通过')
    expect(formatNotificationBody(approved)).toBe('复核通过')
  })

  it('opens the moderated content page', () => {
    expect(notificationTargetPath(approved)).toBe('/inbox/moderated')
  })
})
