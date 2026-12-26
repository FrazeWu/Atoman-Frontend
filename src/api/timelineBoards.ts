import { useApiUrl } from '@/composables/useApi'
import { apiDeleteJson, apiGet, apiGetRaw, apiPostJson, apiPutJson } from '@/api/client'
import type {
  CalendarConfig,
  TimePoint,
  TimelineAxisMode,
  TimelineBoardDetail,
  TimelineBoardEdge,
  TimelineBoardEntity,
  TimelineBoardLane,
  TimelineBoardLink,
  TimelineBoardNode,
  TimelineBoardNodeEntity,
  TimelineBoardSummary,
  TimelineBoardTemplate,
  TimelineEntityKind,
  TimelineFieldDef,
  TimelineLinkKind,
  TimelineLinkSearchItem,
  TimelineNodeKind,
  TimelineRelationType,
  TimelineSavedView,
  TimelineSecondaryCalendar,
  TimelineSourceItem,
  TimelineVisibility,
} from '@/types/timelineBoard'

const base = () => `${useApiUrl()}/timeline`

export interface CreateBoardPayload {
  title: string
  description?: string
  template_key?: string
  axis_mode?: TimelineAxisMode
  secondary_calendar?: TimelineSecondaryCalendar
  timezone?: string
  calendar_config?: CalendarConfig
  visibility?: TimelineVisibility
}

export interface UpdateBoardPayload {
  title?: string
  description?: string
  axis_mode?: TimelineAxisMode
  secondary_calendar?: TimelineSecondaryCalendar
  timezone?: string
  calendar_config?: CalendarConfig
  visibility?: TimelineVisibility
  regenerate_share_token?: boolean
  tags?: string[]
  tag_colors?: Record<string, string>
  field_defs?: TimelineFieldDef[]
  saved_views?: TimelineSavedView[]
}

export interface NodeMutationPayload {
  lane_id?: string | null
  clear_lane?: boolean
  parent_node_id?: string | null
  clear_parent?: boolean
  anchor_node_id?: string | null
  clear_anchor?: boolean
  anchor_offset_days?: number
  node_kind?: TimelineNodeKind
  title?: string
  body?: string
  cover_url?: string
  scheduled?: boolean
  start_value?: TimePoint
  end_value?: TimePoint | null
  sort_order?: number
  narrative_order?: number
  color?: string
  tags?: string[]
  sources?: TimelineSourceItem[]
  custom_fields?: Record<string, string | number | boolean>
}

export const timelineBoardsApi = {
  listTemplates: () => apiGet<TimelineBoardTemplate[]>(`${base()}/templates`),

  listBoards: async (params: {
    scope: 'mine' | 'public'
    search?: string
    axis_mode?: string
    page?: number
    limit?: number
  }): Promise<{ data: TimelineBoardSummary[]; total: number }> => {
    const q = new URLSearchParams()
    q.set('scope', params.scope)
    if (params.search?.trim()) q.set('search', params.search.trim())
    if (params.axis_mode?.trim()) q.set('axis_mode', params.axis_mode.trim())
    if (params.page) q.set('page', String(params.page))
    if (params.limit) q.set('limit', String(params.limit))
    const json = await apiGetRaw<{ data?: TimelineBoardSummary[]; total?: number }>(`${base()}/boards?${q.toString()}`)
    return { data: json.data ?? [], total: json.total ?? 0 }
  },

  getBoard: (id: string, shareToken?: string) => {
    const q = shareToken ? `?share_token=${encodeURIComponent(shareToken)}` : ''
    return apiGet<TimelineBoardDetail>(`${base()}/boards/${encodeURIComponent(id)}${q}`)
  },

  createBoard: (payload: CreateBoardPayload) =>
    apiPostJson<TimelineBoardDetail>(`${base()}/boards`, payload),

  updateBoard: (id: string, payload: UpdateBoardPayload) =>
    apiPutJson<TimelineBoardDetail>(`${base()}/boards/${encodeURIComponent(id)}`, payload),

  deleteBoard: (id: string) =>
    apiDeleteJson<{ ok: boolean }>(`${base()}/boards/${encodeURIComponent(id)}`),

  duplicateBoard: (id: string, shareToken?: string) => {
    const q = shareToken ? `?share_token=${encodeURIComponent(shareToken)}` : ''
    return apiPostJson<TimelineBoardDetail>(`${base()}/boards/${encodeURIComponent(id)}/duplicate${q}`, {})
  },

  importBoard: (payload: unknown) =>
    apiPostJson<TimelineBoardDetail>(`${base()}/boards/import`, payload),

  exportBoardJSON: (id: string, shareToken?: string) => {
    const q = shareToken ? `?format=json&share_token=${encodeURIComponent(shareToken)}` : '?format=json'
    return apiGet<unknown>(`${base()}/boards/${encodeURIComponent(id)}/export${q}`)
  },

  exportBoardMarkdown: async (id: string, shareToken?: string): Promise<string> => {
    const q = shareToken ? `?format=markdown&share_token=${encodeURIComponent(shareToken)}` : '?format=markdown'
    const res = await fetch(`${base()}/boards/${encodeURIComponent(id)}/export${q}`, {
      credentials: 'include',
    })
    if (!res.ok) throw new Error('导出失败')
    return res.text()
  },

  createLane: (boardId: string, payload: { title: string; color?: string; description?: string }) =>
    apiPostJson<TimelineBoardLane>(`${base()}/boards/${encodeURIComponent(boardId)}/lanes`, payload),

  updateLane: (laneId: string, payload: { title?: string; color?: string; description?: string; collapsed?: boolean; sort_order?: number }) =>
    apiPutJson<TimelineBoardLane>(`${base()}/lanes/${encodeURIComponent(laneId)}`, payload),

  deleteLane: (laneId: string) =>
    apiDeleteJson<{ ok: boolean }>(`${base()}/lanes/${encodeURIComponent(laneId)}`),

  reorderLanes: (boardId: string, laneIds: string[]) =>
    apiPutJson<{ ok: boolean }>(`${base()}/boards/${encodeURIComponent(boardId)}/lanes/reorder`, { lane_ids: laneIds }),

  createNode: (boardId: string, payload: NodeMutationPayload) =>
    apiPostJson<TimelineBoardNode>(`${base()}/boards/${encodeURIComponent(boardId)}/nodes`, payload),

  updateNode: (nodeId: string, payload: NodeMutationPayload) =>
    apiPutJson<TimelineBoardNode>(`${base()}/nodes/${encodeURIComponent(nodeId)}`, payload),

  deleteNode: (nodeId: string) =>
    apiDeleteJson<{ ok: boolean }>(`${base()}/nodes/${encodeURIComponent(nodeId)}`),

  reorderNodes: (boardId: string, items: Array<{ id: string; lane_id?: string | null; scheduled?: boolean; sort_order: number }>) =>
    apiPutJson<{ ok: boolean }>(`${base()}/boards/${encodeURIComponent(boardId)}/nodes/reorder`, { items }),

  createEdge: (boardId: string, payload: { source_node_id: string; target_node_id: string; relation_type: TimelineRelationType; label?: string; note?: string }) =>
    apiPostJson<TimelineBoardEdge>(`${base()}/boards/${encodeURIComponent(boardId)}/edges`, payload),

  updateEdge: (edgeId: string, payload: { relation_type?: TimelineRelationType; label?: string; note?: string }) =>
    apiPutJson<TimelineBoardEdge>(`${base()}/edges/${encodeURIComponent(edgeId)}`, payload),

  deleteEdge: (edgeId: string) =>
    apiDeleteJson<{ ok: boolean }>(`${base()}/edges/${encodeURIComponent(edgeId)}`),

  createLink: (nodeId: string, payload: { target_kind: TimelineLinkKind; target_id?: string; title: string; subtitle?: string; url?: string }) =>
    apiPostJson<TimelineBoardLink>(`${base()}/nodes/${encodeURIComponent(nodeId)}/links`, payload),

  deleteLink: (linkId: string) =>
    apiDeleteJson<{ ok: boolean }>(`${base()}/links/${encodeURIComponent(linkId)}`),

  searchLinks: (kind: TimelineLinkKind, q: string) =>
    apiGet<TimelineLinkSearchItem[]>(`${base()}/link-search?kind=${encodeURIComponent(kind)}&q=${encodeURIComponent(q)}&limit=12`),

  lookupChineseEra: (year: number) =>
    apiGet<{ year: number; year_label: string; ganzhi: string; matches: Array<{ polity: string; ruler_or_era: string; label: string }> }>(
      `${base()}/chinese-era?year=${encodeURIComponent(String(year))}`,
    ),

  quickImport: (boardId: string, text: string) =>
    apiPostJson<{ created_lanes: number; created_nodes: number }>(
      `${base()}/boards/${encodeURIComponent(boardId)}/quick-import`,
      { text },
    ),

  createFromHistory: (collectionId: string) =>
    apiPostJson<TimelineBoardDetail>(
      `${base()}/boards/from-history/${encodeURIComponent(collectionId)}`,
      {},
    ),

  listHistoryCollections: async () => {
    const json = await apiGetRaw<{ data?: Array<{ id: string; title: string; subtitle?: string; summary?: string }> }>(
      `${useApiUrl()}/history/collections?limit=50`,
    )
    return json.data ?? []
  },

  createEntity: (boardId: string, payload: { kind: TimelineEntityKind; name: string; description?: string; color?: string }) =>
    apiPostJson<TimelineBoardEntity>(`${base()}/boards/${encodeURIComponent(boardId)}/entities`, payload),

  updateEntity: (entityId: string, payload: { kind?: TimelineEntityKind; name?: string; description?: string; color?: string }) =>
    apiPutJson<TimelineBoardEntity>(`${base()}/entities/${encodeURIComponent(entityId)}`, payload),

  deleteEntity: (entityId: string) =>
    apiDeleteJson<{ ok: boolean }>(`${base()}/entities/${encodeURIComponent(entityId)}`),

  bindNodeEntity: (nodeId: string, payload: { entity_id: string; role?: string }) =>
    apiPostJson<TimelineBoardNodeEntity>(`${base()}/nodes/${encodeURIComponent(nodeId)}/entities`, payload),

  deleteNodeEntity: (bindingId: string) =>
    apiDeleteJson<{ ok: boolean }>(`${base()}/node-entities/${encodeURIComponent(bindingId)}`),
}
