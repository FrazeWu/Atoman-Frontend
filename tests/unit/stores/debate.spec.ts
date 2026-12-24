import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuthStore } from '@/stores/auth'
import { useDebateStore } from '@/stores/debate'

const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })
const deferred = <T>() => {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>((promiseResolve) => { resolve = promiseResolve })
  return { promise, resolve }
}

describe('debate store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    vi.mocked(fetch).mockReset()
  })

  it('uses the wiki list query and appends paginated results', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({
        data: [{ id: 'first' }],
        meta: { page: 1, page_size: 15, total: 2, has_more: true },
      }))
      .mockResolvedValueOnce(response({
        data: [{ id: 'second' }],
        meta: { page: 2, page_size: 15, total: 2, has_more: false },
      }))
    const store = useDebateStore()

    await store.fetchDebates({ status: 'active', search: '能源', tag: '政策', page: 1, pageSize: 15 })
    await store.fetchDebates({ status: 'active', search: '能源', tag: '政策', page: 2, pageSize: 15 })

    expect(fetch).toHaveBeenNthCalledWith(1, '/api/v1/debate/topics?status=active&search=%E8%83%BD%E6%BA%90&tag=%E6%94%BF%E7%AD%96&page=1&page_size=15', { credentials: 'include' })
    expect(store.debates.map(({ id }) => id)).toEqual(['first', 'second'])
    expect(store.debatesTotal).toBe(2)
    expect(store.debatesMeta).toEqual({ page: 2, page_size: 15, total: 2, has_more: false })
  })

  it('keeps the latest debate list when requests resolve out of order', async () => {
    let resolveFirst!: (value: Response) => void
    const first = new Promise<Response>((resolve) => { resolveFirst = resolve })
    vi.mocked(fetch)
      .mockReturnValueOnce(first)
      .mockResolvedValueOnce(response({ data: [{ id: 'latest' }], meta: { total: 1 } }))
    const store = useDebateStore()

    const staleRequest = store.fetchDebates({ search: 'old' })
    await store.fetchDebates({ search: 'new' })
    resolveFirst(response({ data: [{ id: 'stale' }], meta: { total: 1 } }))
    await staleRequest

    expect(store.debates.map(({ id }) => id)).toEqual(['latest'])
  })

  it('keeps the latest current debate when requests resolve out of order', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const store = useDebateStore()

    const firstRequest = store.fetchDebate('topic-a')
    const secondRequest = store.fetchDebate('topic-b')
    second.resolve(response({ data: { id: 'topic-b', title: 'B' } }))
    await secondRequest
    first.resolve(response({ data: { id: 'topic-a', title: 'A' } }))

    expect(await firstRequest).toBeNull()
    expect(store.currentDebate?.id).toBe('topic-b')
  })

  it('keeps the latest revision owner when requests resolve out of order', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const store = useDebateStore()

    const firstRequest = store.fetchRevisions('topic-a')
    const secondRequest = store.fetchRevisions('topic-b')
    expect(store.revisionsLoading).toBe(true)
    second.resolve(response({ data: [{ id: 'revision-b' }] }))
    await secondRequest
    first.resolve(response({ data: [{ id: 'revision-a' }] }))

    expect(await firstRequest).toBeNull()
    expect(store.revisions.map(({ id }) => id)).toEqual(['revision-b'])
    expect(store.revisionsLoading).toBe(false)
  })

  it('keeps the latest vote owner when requests resolve out of order', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const store = useDebateStore()

    const firstRequest = store.fetchVotes('topic-a')
    const secondRequest = store.fetchVotes('topic-b')
    expect(store.votesLoading).toBe(true)
    second.resolve(response({ data: {
      yes_votes: 2,
      no_votes: 0,
      total_votes: 2,
      current_direction: '',
      current_user_vote: '',
    } }))
    await secondRequest
    first.resolve(response({ data: {
      yes_votes: 0,
      no_votes: 1,
      total_votes: 1,
      current_direction: '',
      current_user_vote: '',
    } }))

    expect(await firstRequest).toBeNull()
    expect(store.voteSummary?.total_votes).toBe(2)
    expect(store.votesLoading).toBe(false)
  })

  it('keeps the latest relation graph owner when requests resolve out of order', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const store = useDebateStore()

    const firstRequest = store.fetchRelationGraph('topic-a', 'graph')
    const secondRequest = store.fetchRelationGraph('topic-b', 'graph')
    second.resolve(response({ data: { root_id: 'topic-b', nodes: [], relations: [], expandable_node_ids: [] } }))
    await secondRequest
    first.resolve(response({ data: { root_id: 'topic-a', nodes: [], relations: [], expandable_node_ids: [] } }))

    expect(await firstRequest).toBeNull()
    expect(store.relationGraph?.root_id).toBe('topic-b')
    expect(store.relationLoading).toBe(false)
  })

  it('returns concurrent depth-one fragments without replacing the owned root graph', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({
        data: { root_id: 'root', nodes: [], relations: [], expandable_node_ids: ['child-a', 'child-b'] },
      }))
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const store = useDebateStore()

    await store.fetchRelationGraph('root', 'tree', 3)
    const firstRequest = store.fetchRelationGraph('child-a', 'tree', 1)
    const secondRequest = store.fetchRelationGraph('child-b', 'tree', 1)
    second.resolve(response({
      data: { root_id: 'child-b', nodes: [], relations: [], expandable_node_ids: [] },
    }))
    first.resolve(response({
      data: { root_id: 'child-a', nodes: [], relations: [], expandable_node_ids: [] },
    }))

    expect((await firstRequest)?.root_id).toBe('child-a')
    expect((await secondRequest)?.root_id).toBe('child-b')
    expect(store.relationGraph?.root_id).toBe('root')
  })

  it('invalidates every singleton request when the store resets', async () => {
    const current = deferred<Response>()
    const revisionList = deferred<Response>()
    const votes = deferred<Response>()
    const graph = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(current.promise)
      .mockReturnValueOnce(revisionList.promise)
      .mockReturnValueOnce(votes.promise)
      .mockReturnValueOnce(graph.promise)
    const store = useDebateStore()

    const requests = [
      store.fetchDebate('topic-a'),
      store.fetchRevisions('topic-a'),
      store.fetchVotes('topic-a'),
      store.fetchRelationGraph('topic-a', 'graph'),
    ]
    store.resetStore()
    current.resolve(response({ data: { id: 'topic-a' } }))
    revisionList.resolve(response({ data: [{ id: 'revision-a' }] }))
    votes.resolve(response({ data: { total_votes: 1 } }))
    graph.resolve(response({ data: { root_id: 'topic-a', nodes: [], relations: [] } }))

    expect(await Promise.all(requests)).toEqual([null, null, null, null])
    expect(store.currentDebate).toBeNull()
    expect(store.revisions).toEqual([])
    expect(store.voteSummary).toBeNull()
    expect(store.relationGraph).toBeNull()
    expect(store.revisionsLoading).toBe(false)
    expect(store.votesLoading).toBe(false)
    expect(store.relationLoading).toBe(false)
  })

  it('tracks wiki saves and revision fetches independently', async () => {
    const save = deferred<Response>()
    const revisionList = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(save.promise)
      .mockReturnValueOnce(revisionList.promise)
    const store = useDebateStore()

    const saveRequest = store.saveWiki('topic-a', {
      title: 'A',
      description: '',
      content: '',
      tags: [],
      edit_summary: 'Save A',
      base_revision: 'revision-a',
    })
    const revisionsRequest = store.fetchRevisions('topic-a')
    expect(store.wikiSaving).toBe(true)
    expect(store.revisionsLoading).toBe(true)
    expect(store.loading).toBe(false)

    save.resolve(response({ data: { id: 'topic-a', current_revision_id: 'revision-b' } }))
    await saveRequest
    expect(store.wikiSaving).toBe(false)
    expect(store.revisionsLoading).toBe(true)

    revisionList.resolve(response({ data: [{ id: 'revision-b' }] }))
    await revisionsRequest
    expect(store.revisionsLoading).toBe(false)
  })

  it('clears debate loading when a wiki save supersedes the fetch', async () => {
    const debate = deferred<Response>()
    const save = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(debate.promise)
      .mockReturnValueOnce(save.promise)
    const store = useDebateStore()

    const debateRequest = store.fetchDebate('topic-a')
    const saveRequest = store.saveWiki('topic-b', {
      title: 'B',
      description: '',
      content: '',
      tags: [],
      edit_summary: 'Save B',
      base_revision: 'revision-b',
    })
    save.resolve(response({ data: { id: 'topic-b' } }))
    await saveRequest
    expect(store.loading).toBe(false)
    expect(store.currentDebate?.id).toBe('topic-b')

    debate.resolve(response({ data: { id: 'topic-a' } }))
    expect(await debateRequest).toBeNull()
    expect(store.currentDebate?.id).toBe('topic-b')
  })

  it('does not clear a newer debate fetch when an older wiki save finishes', async () => {
    const firstDebate = deferred<Response>()
    const save = deferred<Response>()
    const latestDebate = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(firstDebate.promise)
      .mockReturnValueOnce(save.promise)
      .mockReturnValueOnce(latestDebate.promise)
    const store = useDebateStore()

    const firstRequest = store.fetchDebate('topic-a')
    const saveRequest = store.saveWiki('topic-b', {
      title: 'B',
      description: '',
      content: '',
      tags: [],
      edit_summary: 'Save B',
      base_revision: 'revision-b',
    })
    const latestRequest = store.fetchDebate('topic-c')
    save.resolve(response({ data: { id: 'topic-b' } }))
    await saveRequest
    expect(store.loading).toBe(true)
    expect(store.currentDebate).toBeNull()

    latestDebate.resolve(response({ data: { id: 'topic-c' } }))
    await latestRequest
    firstDebate.resolve(response({ data: { id: 'topic-a' } }))
    expect(await firstRequest).toBeNull()
    expect(store.loading).toBe(false)
    expect(store.currentDebate?.id).toBe('topic-c')
  })

  it('keeps wiki saving active until the latest save finishes', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    vi.mocked(fetch)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const store = useDebateStore()
    const payload = {
      title: 'Title',
      description: '',
      content: '',
      tags: [],
      edit_summary: 'Save',
      base_revision: 'revision-a',
    }

    const firstRequest = store.saveWiki('topic-a', payload)
    const secondRequest = store.saveWiki('topic-b', payload)
    first.resolve(response({ data: { id: 'topic-a' } }))
    await firstRequest
    expect(store.wikiSaving).toBe(true)
    expect(store.currentDebate).toBeNull()

    second.resolve(response({ data: { id: 'topic-b' } }))
    await secondRequest
    expect(store.wikiSaving).toBe(false)
    expect(store.currentDebate?.id).toBe('topic-b')
  })

  it('saves a wiki revision and updates the current debate', async () => {
    const auth = useAuthStore()
    auth.token = 'wiki-token'
    vi.mocked(fetch).mockResolvedValue(response({ data: { id: 'topic-1', current_revision_id: 'revision-2' } }))
    const store = useDebateStore()

    const result = await store.saveWiki('topic-1', {
      title: '新标题',
      description: '摘要',
      content: '正文',
      tags: ['科学'],
      edit_summary: '更新证据',
      base_revision: 'revision-1',
    })

    expect(fetch).toHaveBeenCalledWith('/api/v1/debate/topics/topic-1', expect.objectContaining({
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer wiki-token' },
      body: JSON.stringify({
        title: '新标题',
        description: '摘要',
        content: '正文',
        tags: ['科学'],
        edit_summary: '更新证据',
        base_revision: 'revision-1',
      }),
    }))
    expect(result).toEqual({ ok: true, debate: expect.objectContaining({ current_revision_id: 'revision-2' }) })
    expect(store.currentDebate?.current_revision_id).toBe('revision-2')
  })

  it('returns nested revision conflict details without clearing the current debate', async () => {
    const auth = useAuthStore()
    auth.token = 'wiki-token'
    vi.mocked(fetch).mockResolvedValue(response({
      error: {
        code: 'debate.edit_conflict',
        message: 'The debate changed while you were editing',
        details: { base_revision_id: 'revision-1', current_revision_id: 'revision-2' },
      },
    }, 409))
    const store = useDebateStore()
    store.currentDebate = { id: 'topic-1', current_revision_id: 'revision-1' } as never

    const result = await store.saveWiki('topic-1', {
      title: '冲突标题',
      description: '',
      content: '',
      tags: [],
      edit_summary: '冲突编辑',
      base_revision: 'revision-1',
    })

    expect(result).toEqual({
      ok: false,
      conflict: { base_revision_id: 'revision-1', current_revision_id: 'revision-2' },
    })
    expect(store.currentDebate?.current_revision_id).toBe('revision-1')
    expect(store.error).toBeNull()
  })

  it('fetches, sets, and removes the current debate vote with conditional auth', async () => {
    const voteData = {
      yes_votes: 7,
      no_votes: 3,
      total_votes: 10,
      current_direction: 'yes',
      current_user_vote: 'yes',
    }
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: voteData }))
      .mockResolvedValueOnce(response({ data: voteData }))
      .mockResolvedValueOnce(response({ data: voteData }))
    const store = useDebateStore()

    await store.fetchVotes('topic-1')
    expect(fetch).toHaveBeenNthCalledWith(1, '/api/v1/debate/topics/topic-1/votes', { credentials: 'include', headers: {} })

    const auth = useAuthStore()
    auth.token = 'vote-token'
    await store.setVote('topic-1', 'yes')
    expect(fetch).toHaveBeenNthCalledWith(2, '/api/v1/debate/topics/topic-1/vote', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer vote-token' },
      body: JSON.stringify({ direction: 'yes' }),
    })

    await store.removeVote('topic-1')
    expect(fetch).toHaveBeenNthCalledWith(3, '/api/v1/debate/topics/topic-1/vote', {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: 'Bearer vote-token' },
    })
    expect(store.voteSummary).toEqual(voteData)
  })

  it('loads revision history, a revision, and its diff', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: [{ id: 'revision-2' }] }))
      .mockResolvedValueOnce(response({ data: { id: 'revision-2', version_number: 2 } }))
      .mockResolvedValueOnce(response({
        data: { revision_id: 'revision-2', against_revision_id: 'revision-1', changes: {} },
      }))
    const store = useDebateStore()

    const revisions = await store.fetchRevisions('topic-1')
    const revision = await store.fetchRevision('topic-1', 'revision-2')
    const diff = await store.fetchRevisionDiff('topic-1', 'revision-2', 'revision-1')

    expect(fetch).toHaveBeenNthCalledWith(1, '/api/v1/debate/topics/topic-1/revisions', { credentials: 'include' })
    expect(fetch).toHaveBeenNthCalledWith(2, '/api/v1/debate/topics/topic-1/revisions/revision-2', { credentials: 'include' })
    expect(fetch).toHaveBeenNthCalledWith(3, '/api/v1/debate/topics/topic-1/revisions/revision-2/diff?against=revision-1', { credentials: 'include' })
    expect(revisions?.[0]?.id).toBe('revision-2')
    expect(revision?.version_number).toBe(2)
    expect(diff?.against_revision_id).toBe('revision-1')
    expect(store.revisions[0]?.id).toBe('revision-2')
  })

  it('reverts a revision and reconfirms a stale reference with the wiki concurrency body', async () => {
    const auth = useAuthStore()
    auth.token = 'editor-token'
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: { id: 'topic-1', current_revision_id: 'revision-3' } }))
      .mockResolvedValueOnce(response({ data: { id: 'topic-1', current_revision_id: 'revision-4' } }))
    const store = useDebateStore()

    await store.revertRevision('topic-1', 'revision-1', {
      base_revision: 'revision-2',
      edit_summary: '恢复旧版本',
    })
    await store.reconfirmReference('topic-1', 'relation-1', {
      base_revision: 'revision-3',
      edit_summary: '刷新引用',
    })

    expect(fetch).toHaveBeenNthCalledWith(1, '/api/v1/debate/topics/topic-1/revisions/revision-1/revert', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer editor-token' },
      body: JSON.stringify({ base_revision: 'revision-2', edit_summary: '恢复旧版本' }),
    })
    expect(fetch).toHaveBeenNthCalledWith(2, '/api/v1/debate/topics/topic-1/references/relation-1/reconfirm', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer editor-token' },
      body: JSON.stringify({ base_revision: 'revision-3', edit_summary: '刷新引用' }),
    })
    expect(store.currentDebate?.current_revision_id).toBe('revision-4')
  })

  it('loads immutable conclusion events', async () => {
    vi.mocked(fetch).mockResolvedValue(response({ data: [{ id: 'event-1', direction: 'yes' }] }))
    const store = useDebateStore()

    const conclusions = await store.fetchConclusions('topic-1')

    expect(fetch).toHaveBeenCalledWith('/api/v1/debate/topics/topic-1/conclusions', { credentials: 'include' })
    expect(conclusions?.[0]?.direction).toBe('yes')
  })

  it('loads a relation graph with an optional depth', async () => {
    vi.mocked(fetch).mockResolvedValue(response({
      data: { root_id: 'root', nodes: [], relations: [], expandable_node_ids: ['next'] },
    }))
    const store = useDebateStore()

    await store.fetchRelationGraph('root', 'graph', 3)

    expect(fetch).toHaveBeenCalledWith('/api/v1/debates/root/relations?view=graph&depth=3', { credentials: 'include' })
    expect(store.relationGraph?.root_id).toBe('root')
    expect(store.relationGraph?.expandable_node_ids).toEqual(['next'])
  })

  it('does not expose removed argument and manual relation capabilities', () => {
    const store = useDebateStore()
    const removedCapabilities = [
      ['argument', 'List'],
      ['arguments', 'Page'],
      ['arguments', 'HasMore'],
      ['user', 'Votes'],
      ['fetch', 'Arguments'],
      ['create', 'Relation'],
      ['delete', 'Relation'],
      ['conclude', 'Debate'],
      ['reopen', 'Debate'],
      ['voteTo', 'Conclude'],
      ['create', 'Argument'],
      ['update', 'Argument'],
      ['delete', 'Argument'],
      ['vote', 'Argument'],
      ['removeArgument', 'Vote'],
      ['addArgument', 'Reference'],
      ['removeArgument', 'Reference'],
      ['addDebate', 'Reference'],
      ['removeDebate', 'Reference'],
    ].map(parts => parts.join(''))

    for (const capability of removedCapabilities) {
      expect(store).not.toHaveProperty(capability)
    }
  })

  it('keeps the two-argument relation graph call compatible', async () => {
    vi.mocked(fetch).mockResolvedValue(response({ data: { root_id: 'root', nodes: [], relations: [] } }))
    const store = useDebateStore()

    await store.fetchRelationGraph('root', 'tree')

    expect(fetch).toHaveBeenCalledWith('/api/v1/debates/root/relations?view=tree', { credentials: 'include' })
  })

  it('searches the real list endpoint and keeps only citable active debates', async () => {
    vi.mocked(fetch).mockResolvedValue(response({
      data: [
        { id: 'yes', status: 'active', current_conclusion_event_id: 'event-1', conclusion_type: 'yes' },
        { id: 'no', status: 'active', current_conclusion_event_id: 'event-2', conclusion_type: 'no' },
        { id: 'pending', status: 'active', conclusion_type: '' },
        { id: 'archived', status: 'archived', current_conclusion_event_id: 'event-3', conclusion_type: 'yes' },
        { id: 'legacy', status: 'active', current_conclusion_event_id: 'event-4', conclusion_type: 'inconclusive' },
      ],
    }))
    const store = useDebateStore()

    const results = await store.searchCitableDebates('肺癌', 'no')

    expect(fetch).toHaveBeenCalledWith('/api/v1/debate/topics?search=%E8%82%BA%E7%99%8C&status=active&page_size=10', { credentials: 'include' })
    expect(results.map(({ id }) => id)).toEqual(['yes'])
  })

  it('reports an actionable reference error when debate creation fails', async () => {
    vi.mocked(fetch).mockResolvedValue(response({
      error: { code: 'reference.invalid_target', message: 'Reference is unavailable' },
    }, 400))
    const store = useDebateStore()

    const created = await store.createDebate({
      title: '辩题', description: '', content: '@post:missing', tags: [],
    })

    expect(created).toBeNull()
    expect(store.error).toBe('请从候选中选择有效引用')
  })

  it('supports structured entries CRUD and evidence sufficiency votes', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: [{ id: 'entry-1', entry_type: 'claim' }] }))
      .mockResolvedValueOnce(response({ data: { id: 'entry-2', parent_id: 'entry-1', entry_type: 'evidence' } }))
      .mockResolvedValueOnce(response({ data: { id: 'entry-2', parent_id: 'entry-1', entry_type: 'evidence', content: 'updated' } }))
      .mockResolvedValueOnce(response({ data: { message: 'Entry deleted' } }))
      .mockResolvedValueOnce(response({ data: { yes_votes: 1, no_votes: 0, total_votes: 1, current_direction: '', current_user_vote: '', evidence_sufficient: 1, evidence_total: 1, current_user_evidence_vote: 'sufficient' } }))
      .mockResolvedValueOnce(response({ data: { yes_votes: 1, no_votes: 0, total_votes: 1, current_direction: '', current_user_vote: '', evidence_sufficient: 0, evidence_total: 0, current_user_evidence_vote: '' } }))

    const store = useDebateStore()
    await store.fetchEntries('topic-1')
    expect(store.entries.map(item => item.id)).toEqual(['entry-1'])

    await store.createEntry('topic-1', { entry_type: 'evidence', parent_id: 'entry-1', content: '@post:abc' })
    expect(store.entries.map(item => item.id)).toEqual(['entry-1', 'entry-2'])

    await store.updateEntry('topic-1', 'entry-2', { content: 'updated' })
    expect(store.entries.find(item => item.id === 'entry-2')?.content).toBe('updated')

    await store.deleteEntry('topic-1', 'entry-1')
    expect(store.entries).toEqual([])

    const evVoted = await store.setEvidenceVote('topic-1', 'sufficient')
    expect(evVoted?.current_user_evidence_vote).toBe('sufficient')
    expect(store.voteSummary?.evidence_sufficient).toBe(1)

    const evRemoved = await store.removeEvidenceVote('topic-1')
    expect(evRemoved?.current_user_evidence_vote).toBe('')
  })

  it('supports community challenge listing, creation, voting and reset', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: [{ id: 'ch-1', status: 'open', uphold_votes: 0 }] }))
      .mockResolvedValueOnce(response({ data: { id: 'ch-2', status: 'open', uphold_votes: 0 } }))
      .mockResolvedValueOnce(response({ data: { id: 'ch-2', status: 'open', uphold_votes: 1, current_user_vote: 'uphold' } }))
      .mockResolvedValueOnce(response({ data: { id: 'ch-2', status: 'open', uphold_votes: 0, current_user_vote: '' } }))

    const store = useDebateStore()
    await store.fetchChallenges('topic-1', 'open')
    expect(fetch).toHaveBeenNthCalledWith(1, '/api/v1/debate/topics/topic-1/challenges?status=open', { credentials: 'include', headers: {} })
    expect(store.challenges.map(c => c.id)).toEqual(['ch-1'])

    await store.createChallenge('topic-1', { target_type: 'entry', target_id: 'e-1', reason_code: 'mismatch', rationale: 'why' })
    expect(store.challenges.map(c => c.id)).toEqual(['ch-2', 'ch-1'])

    await store.voteChallenge('topic-1', 'ch-2', 'uphold')
    expect(store.challenges[0]?.uphold_votes).toBe(1)

    await store.removeChallengeVote('topic-1', 'ch-2')
    expect(store.challenges[0]?.uphold_votes).toBe(0)

    store.resetStore()
    expect(store.entries).toEqual([])
    expect(store.challenges).toEqual([])
  })

  it('follows, unfollows and keeps the follower count from the server', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: { following: false, follower_count: 3 } }))
      .mockResolvedValueOnce(response({ data: { following: true, follower_count: 4 } }))
      .mockResolvedValueOnce(response({ data: { following: false, follower_count: 3 } }))
    const store = useDebateStore()

    await store.fetchFollowState('topic-1')
    expect(fetch).toHaveBeenNthCalledWith(1, '/api/v1/debate/topics/topic-1/follow', { credentials: 'include', headers: {} })
    expect(store.followState).toEqual({ debateId: 'topic-1', following: false, follower_count: 3 })

    expect(await store.followDebate('topic-1')).toBe(true)
    expect(vi.mocked(fetch).mock.calls[1]?.[1]).toMatchObject({ method: 'PUT' })
    expect(store.followState).toEqual({ debateId: 'topic-1', following: true, follower_count: 4 })

    expect(await store.unfollowDebate('topic-1')).toBe(true)
    expect(vi.mocked(fetch).mock.calls[2]?.[1]).toMatchObject({ method: 'DELETE' })
    expect(store.followState?.following).toBe(false)
    expect(store.followPending).toBe(false)
  })

  it('keeps the previous follow state and reports an error when the follow request fails', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: { following: false, follower_count: 1 } }))
      .mockResolvedValueOnce(response({ error: { message: 'boom' } }, 500))
    const store = useDebateStore()

    await store.fetchFollowState('topic-1')
    expect(await store.followDebate('topic-1')).toBe(false)
    expect(store.followState?.following).toBe(false)
    expect(store.error).toBe('关注失败，请重试')
    expect(store.followPending).toBe(false)
  })

  it('ignores a stale follow response after the store resets', async () => {
    const pending = deferred<Response>()
    vi.mocked(fetch).mockReturnValueOnce(pending.promise)
    const store = useDebateStore()

    const request = store.followDebate('topic-1')
    store.resetStore()
    pending.resolve(response({ data: { following: true, follower_count: 9 } }))
    await request

    expect(store.followState).toBeNull()
  })

  it('loads followed debates with pagination and clears them on reset', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(response({ data: [{ id: 'a' }], meta: { page: 1, page_size: 1, total: 2, has_more: true } }))
      .mockResolvedValueOnce(response({ data: [{ id: 'b' }], meta: { page: 2, page_size: 1, total: 2, has_more: false } }))
    const store = useDebateStore()

    await store.fetchFollowedDebates({ page: 1, pageSize: 1 })
    await store.fetchFollowedDebates({ page: 2, pageSize: 1 })

    expect(fetch).toHaveBeenNthCalledWith(1, '/api/v1/debate/follows?page=1&page_size=1', { credentials: 'include', headers: {} })
    expect(store.followedDebates.map(({ id }) => id)).toEqual(['a', 'b'])
    expect(store.followedMeta.has_more).toBe(false)

    store.resetStore()
    expect(store.followedDebates).toEqual([])
  })
})
