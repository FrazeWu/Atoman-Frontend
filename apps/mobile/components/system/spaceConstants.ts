export interface SpaceDefinition {
  key: string
  name: string
  icon: string
  badge?: string
  path: string
}

export const ATOMAN_SPACES: SpaceDefinition[] = [
  { key: 'global', name: '首页', icon: 'compass', path: '/' },
  { key: 'feed', name: '订阅', icon: 'feed', path: '/feed' },
  { key: 'music', name: '音乐', icon: 'music', path: '/music' },
  { key: 'podcast', name: '播客', icon: 'mic', path: '/podcasts' },
  { key: 'video', name: '视频', icon: 'play', path: '/videos' },
  { key: 'forum', name: '论坛', icon: 'forum', path: '/forum' },
  { key: 'timeline', name: '纪年', icon: 'clock', path: '/history' },
  { key: 'timelines', name: '时间线', icon: 'clock', path: '/timeline' },
  { key: 'books', name: '阅读', icon: 'books', path: '/books' },
  { key: 'movies', name: '影视', icon: 'film', path: '/movies' },
  { key: 'blog', name: '博客', icon: 'blog', path: '/posts' },
  { key: 'debate', name: '辩论', icon: 'debate', path: '/debate' },
  { key: 'papers', name: '论文', icon: 'file-text', path: '/papers' },
  { key: 'oracle', name: '甲骨文', icon: 'oracle', path: '/oracle' },
  { key: 'messages', name: '消息', icon: 'messages', path: '/inbox' },
  { key: 'mail', name: '邮件', icon: 'mail', path: '/mail' },
  { key: 'studio', name: '创作台', icon: 'studio', path: '/studio' },
]

export const SPACE_LABELS: Record<string, string> = {
  global: 'Atoman',
  podcast: '播客',
  video: '视频',
  forum: '论坛',
  timeline: '纪年',
  timelines: '时间线',
  feed: '订阅',
  music: '音乐',
  books: '阅读',
  movies: '影视',
  blog: '博客',
  debate: '辩论',
  papers: '论文',
  oracle: '甲骨文',
  mail: '邮件',
  messages: '消息',
  studio: '创作台',
  me: '个人中心',
}

export const SPACE_PATHS: Record<string, string> = {
  global: '/',
  podcast: '/podcasts',
  video: '/videos',
  forum: '/forum',
  timeline: '/history',
  timelines: '/timeline',
  feed: '/feed',
  music: '/music',
  books: '/books',
  movies: '/movies',
  blog: '/posts',
  debate: '/debate',
  papers: '/papers',
  oracle: '/oracle',
  messages: '/inbox',
  mail: '/mail',
  studio: '/studio',
}

export type { NavTabItem } from './bottomNavConstants'
export { SPACE_TABS } from './bottomNavConstants'
