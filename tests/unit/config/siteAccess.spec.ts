import { describe, expect, it } from 'vitest'
import {
  getBlogCommentMode,
  getFeedFullTextMode,
  isForumCategoryRequestEnabled,
  getVisibleModuleKeys,
  isModuleFeatureEnabled,
  mergeSiteAccess,
  siteAccessDetailModules,
} from '@/config/siteAccess'

describe('site access config', () => {
  it('defaults every public module to enabled', () => {
    const access = mergeSiteAccess(null)

    expect(getVisibleModuleKeys(access)).toEqual(['feed', 'blog', 'books', 'music', 'forum', 'debate', 'timeline', 'timelines', 'podcast', 'video', 'papers', 'oracle'])
    expect(access.modules.blog.enabled).toBe(true)
    expect(access.modules.books.enabled).toBe(true)
    expect(access.modules.papers.enabled).toBe(true)
    expect(isModuleFeatureEnabled(access, 'blog', 'post.create')).toBe(true)
    expect(isModuleFeatureEnabled(access, 'podcast', 'podcast.publish')).toBe(true)
    expect(isModuleFeatureEnabled(access, 'video', 'video.publish')).toBe(true)
    expect(isModuleFeatureEnabled(access, 'books', 'books.submit')).toBe(true)
  })

  it('merges partial settings without losing default module feature keys', () => {
    const access = mergeSiteAccess({
      version: 1,
      modules: {
        blog: {
          enabled: true,
          features: {
            'post.create': false,
          },
        },
      },
    })

    expect(access.version).toBe(1)
    expect(access.modules.blog.enabled).toBe(true)
    expect(isModuleFeatureEnabled(access, 'blog', 'post.create')).toBe(false)
    expect(access.modules.blog.features).not.toHaveProperty('channel.manage')
  })

  it('accepts legacy visible payloads', () => {
    const access = mergeSiteAccess({
      modules: {
        music: {
          visible: false,
          features: {
            'music.submit': false,
          },
        },
      },
    })

    expect(access.modules.music.enabled).toBe(false)
    expect(isModuleFeatureEnabled(access, 'music', 'music.submit')).toBe(false)
  })

  it('hides disabled modules from module navigation', () => {
    const access = mergeSiteAccess({
      modules: {
        forum: { enabled: false, features: {} },
      },
    })

    expect(getVisibleModuleKeys(access)).not.toContain('forum')
    expect(isModuleFeatureEnabled(access, 'forum', 'topic.create')).toBe(false)
  })

  it('provides structured defaults for feed blog and forum settings', () => {
    const access = mergeSiteAccess(null)

    expect(access.settings.feed.allow_manage_sources).toBe(true)
    expect(access.settings.feed.allow_add_source).toBe(true)
    expect(getFeedFullTextMode(access)).toBe('per_source')
    expect(getBlogCommentMode(access)).toBe('authenticated')
    expect(isForumCategoryRequestEnabled(access)).toBe(true)
    expect(access.settings.forum.moderator_permissions.review_category_request).toBe(true)
    expect(access.settings.forum.moderator_permissions.pin_topic).toBe(true)
    expect(access.settings.forum.moderator_permissions.lock_topic).toBe(true)
  })

  it('preserves feed source management flags when merging partial settings', () => {
    const access = mergeSiteAccess({
      settings: {
        feed: {
          allow_manage_sources: false,
          allow_add_source: true,
          full_text_mode: 'disabled',
        },
      },
    })

    expect(access.settings.feed.allow_manage_sources).toBe(false)
    expect(access.settings.feed.allow_add_source).toBe(true)
    expect(access.settings.feed.full_text_mode).toBe('disabled')
  })

  it('provides debate threshold defaults, clamps bounds and exposes debate detail module', () => {
    const defaults = mergeSiteAccess(null)
    expect(defaults.settings.debate).toEqual({
      conclusion_min_votes: 5,
      conclusion_threshold_percent: 75,
      challenge_min_votes: 5,
    })
    expect(siteAccessDetailModules).toContain('debate')

    const custom = mergeSiteAccess({
      settings: {
        debate: {
          conclusion_min_votes: 8,
          conclusion_threshold_percent: 80,
          challenge_min_votes: 6,
        },
      },
    })
    expect(custom.settings.debate).toEqual({
      conclusion_min_votes: 8,
      conclusion_threshold_percent: 80,
      challenge_min_votes: 6,
    })

    const clamped = mergeSiteAccess({
      settings: {
        debate: {
          conclusion_min_votes: 1,
          conclusion_threshold_percent: 99,
          challenge_min_votes: 500,
        },
      },
    })
    expect(clamped.settings.debate).toEqual({
      conclusion_min_votes: 3,
      conclusion_threshold_percent: 95,
      challenge_min_votes: 100,
    })
  })
})
