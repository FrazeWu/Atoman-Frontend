export type TimelineAxisMode = 'gregorian' | 'datetime' | 'sequence' | 'custom'
export type TimelineSecondaryCalendar = 'none' | 'chinese'
export type TimelineVisibility = 'private' | 'unlisted' | 'public'
export type TimelineNodeKind = 'event' | 'milestone' | 'span' | 'era_band'
export type TimelineRelationType =
  | 'causes'
  | 'triggers'
  | 'precedes'
  | 'relates_to'
  | 'supports'
  | 'contradicts'
  | 'responds_to'

export type TimelineLinkKind =
  | 'blog_post'
  | 'music_album'
  | 'music_track'
  | 'book'
  | 'movie'
  | 'debate'
  | 'oracle_entry'
  | 'history_event'
  | 'url'

export interface CalendarEra {
  name: string
  abbr?: string
  start_year?: number | null
  end_year?: number | null
  reverse?: boolean
}

export interface CalendarMonth {
  name: string
  days: number
}

export interface CalendarLeapMonth {
  name: string
  after_month_index: number
  days: number
}

export interface CalendarLeapRule {
  type: 'none' | 'every_n' | 'gregorian' | 'list'
  interval?: number
  offset?: number
  years?: number[]
  target_month_index?: number
  extra_days?: number
  use_leap_month?: boolean
}

export interface CalendarConfig {
  name?: string
  has_year_zero?: boolean
  epoch_gregorian_year?: number | null
  eras?: CalendarEra[]
  months?: CalendarMonth[]
  leap_month?: CalendarLeapMonth | null
  leap_rule?: CalendarLeapRule
  weekdays?: string[]
  weekday_offset?: number
  hours_per_day?: number
  minutes_per_hour?: number
  hour_labels?: string[]
  display_template?: string
  short_template?: string
}

export interface TimePoint {
  year?: number | null
  month?: number | null
  day?: number | null
  hour?: number | null
  minute?: number | null
  second?: number | null
  season?: string
  circa?: boolean
  precision?: string
  seq?: number | null
  label?: string
  fuzzy_min?: string
  fuzzy_max?: string
}

export interface TimelineSourceItem {
  title: string
  url?: string
  excerpt?: string
}

export interface TimelineFieldDef {
  key: string
  label: string
  type: 'text' | 'number' | 'select' | 'bool' | 'url'
  options?: string[]
}

export interface TimelineSavedView {
  id: string
  name: string
  view_mode: 'lanes' | 'table' | 'graph' | 'story' | 'grid' | 'matrix'
  order_mode?: 'chronological' | 'narrative'
  lane_filter?: string
  tag_filter?: string
  rel_filter?: string
  search_query?: string
}

export type TimelineEntityKind = 'person' | 'org' | 'place' | 'object' | 'concept'

export interface TimelineBoardEntity {
  id: string
  board_id: string
  kind: TimelineEntityKind
  name: string
  description: string
  color: string
  created_at: string
  updated_at: string
}

export interface TimelineBoardNodeEntity {
  id: string
  board_id: string
  node_id: string
  entity_id: string
  role: string
  created_at: string
}

export interface TimelineBoard {
  id: string
  user_id: string
  title: string
  description: string
  template_key: string
  axis_mode: TimelineAxisMode
  secondary_calendar: TimelineSecondaryCalendar
  timezone: string
  calendar_config: CalendarConfig
  visibility: TimelineVisibility
  share_token?: string
  tags: string[]
  tag_colors: Record<string, string>
  field_defs?: TimelineFieldDef[]
  saved_views?: TimelineSavedView[]
  created_at: string
  updated_at: string
}

export interface TimelineBoardSummary extends TimelineBoard {
  owner_name?: string
  lane_count: number
  node_count: number
  is_owner: boolean
}

export interface TimelineBoardLane {
  id: string
  board_id: string
  title: string
  description: string
  color: string
  sort_order: number
  collapsed: boolean
  created_at: string
  updated_at: string
}

export interface TimelineBoardNode {
  id: string
  board_id: string
  lane_id?: string | null
  parent_node_id?: string | null
  anchor_node_id?: string | null
  anchor_offset_days?: number
  node_kind: TimelineNodeKind
  title: string
  body: string
  cover_url: string
  scheduled: boolean
  start_value: TimePoint
  end_value?: TimePoint | null
  start_sort_key?: number | null
  end_sort_key?: number | null
  sort_order: number
  narrative_order?: number
  color: string
  tags: string[]
  sources: TimelineSourceItem[]
  custom_fields?: Record<string, string | number | boolean>
  start_display?: string
  end_display?: string
  chinese_label?: string
  weekday_label?: string
  created_at: string
  updated_at: string
}

export interface TimelineBoardEdge {
  id: string
  board_id: string
  source_node_id: string
  target_node_id: string
  relation_type: TimelineRelationType
  label: string
  note: string
  created_at: string
  updated_at: string
}

export interface TimelineBoardLink {
  id: string
  board_id: string
  node_id: string
  target_kind: TimelineLinkKind
  target_id: string
  title: string
  subtitle: string
  url: string
  created_at: string
}

export interface TimelineBoardDetail {
  board: TimelineBoard
  owner_name?: string
  is_owner: boolean
  lanes: TimelineBoardLane[]
  nodes: TimelineBoardNode[]
  edges: TimelineBoardEdge[]
  links: TimelineBoardLink[]
  entities?: TimelineBoardEntity[]
  node_entities?: TimelineBoardNodeEntity[]
}

export interface TimelineBoardTemplate {
  key: string
  title: string
  description: string
  axis_mode: TimelineAxisMode
  secondary_calendar: TimelineSecondaryCalendar
  calendar_config: CalendarConfig
  lanes: Array<{ title: string; color: string }>
}

export interface TimelineLinkSearchItem {
  target_kind: TimelineLinkKind
  target_id: string
  title: string
  subtitle?: string
  url: string
}
