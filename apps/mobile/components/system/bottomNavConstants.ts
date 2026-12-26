export interface NavTabItem {
  key: string
  label: string
  icon: string
  path: string
}

export const SPACE_TABS: Record<string, NavTabItem[]> = {
  global: [
    { key: 'home', label: '首页', icon: 'compass', path: '/' },
    { key: 'feed', label: '推荐', icon: 'feed', path: '/feed' },
    { key: 'music', label: '音乐', icon: 'music', path: '/music' },
    { key: 'me', label: '我的', icon: 'person', path: '/me' },
  ],
  podcast: [
    { key: 'discover', label: '发现', icon: 'mic', path: '/podcasts' },
    { key: 'subscriptions', label: '订阅', icon: 'antenna', path: '/podcasts/subscriptions' },
    { key: 'favorites', label: '收藏', icon: 'bookmark', path: '/podcasts/favorites' },
    { key: 'me', label: '我的', icon: 'person', path: '/podcasts/me' },
  ],
  video: [
    { key: 'discover', label: '发现', icon: 'play', path: '/videos' },
    { key: 'search', label: '搜索', icon: 'search', path: '/videos/search' },
    { key: 'subscriptions', label: '订阅', icon: 'antenna', path: '/videos/subscriptions' },
    { key: 'favorites', label: '收藏', icon: 'bookmark', path: '/videos/favorites' },
  ],
  forum: [
    { key: 'topics', label: '话题', icon: 'messages', path: '/forum' },
    { key: 'categories', label: '分类', icon: 'library', path: '/forum/categories' },
    { key: 'search', label: '搜索', icon: 'search', path: '/forum/search' },
    { key: 'me', label: '我的', icon: 'person', path: '/forum/me' },
  ],
  timeline: [
    { key: 'home', label: '纪年', icon: 'clock', path: '/history' },
    { key: 'globe', label: '地球', icon: 'compass', path: '/history/map' },
    { key: 'persons', label: '人物', icon: 'person', path: '/history/persons' },
    { key: 'wiki', label: '史料库', icon: 'library', path: '/history/wiki' },
  ],
  timelines: [
    { key: 'mine', label: '我的', icon: 'clock', path: '/timeline' },
    { key: 'public', label: '公开', icon: 'compass', path: '/timeline?scope=public' },
    { key: 'history', label: '纪年', icon: 'library', path: '/history' },
  ],
  music: [
    { key: 'discover', label: '发现', icon: 'compass', path: '/music' },
    { key: 'search', label: '搜索', icon: 'search', path: '/music/search' },
    { key: 'playlists', label: '歌单', icon: 'playlists', path: '/music/playlists' },
    { key: 'me', label: '我的', icon: 'person', path: '/music/me' },
  ],
  feed: [
    { key: 'featured', label: '浏览', icon: 'compass', path: '/feed' },
    { key: 'following', label: '关注', icon: 'antenna', path: '/feed/following' },
    { key: 'starred', label: '收藏', icon: 'bookmark', path: '/feed/starred' },
    { key: 'me', label: '我的', icon: 'person', path: '/feed/me' },
  ],
  books: [
    { key: 'discover', label: '发现', icon: 'compass', path: '/books' },
    { key: 'shelf', label: '书架', icon: 'shelf', path: '/books/shelf' },
    { key: 'notes', label: '书摘', icon: 'notes', path: '/books/notes' },
    { key: 'me', label: '我的', icon: 'person', path: '/books/me' },
  ],
  movies: [
    { key: 'discover', label: '发现', icon: 'compass', path: '/movies' },
    { key: 'film', label: '电影', icon: 'film', path: '/movies/film' },
    { key: 'tv', label: '剧集', icon: 'tv', path: '/movies/tv' },
    { key: 'me', label: '我的', icon: 'person', path: '/movies/me' },
  ],
  blog: [
    { key: 'discover', label: '发现', icon: 'compass', path: '/posts' },
    { key: 'notes', label: '短笺', icon: 'notes', path: '/posts/notes' },
    { key: 'articles', label: '长文', icon: 'file-text', path: '/posts/articles' },
    { key: 'me', label: '我的', icon: 'person', path: '/posts/me' },
  ],
  debate: [
    { key: 'discover', label: '辩题', icon: 'compass', path: '/debate' },
    { key: 'opinions', label: '观点', icon: 'notes', path: '/debate?tab=opinions' },
    { key: 'subscriptions', label: '关注', icon: 'antenna', path: '/debate?tab=subscriptions' },
    { key: 'me', label: '我的', icon: 'person', path: '/debate?tab=mine' },
  ],
  oracle: [{key:"learn",label:"学习",icon:"books",path:"/oracle"},{key:"catalog",label:"检索",icon:"search",path:"/oracle/catalog"},{key:"research",label:"研究",icon:"notes",path:"/oracle/research"},{key:"profile",label:"我的",icon:"person",path:"/oracle/profile"}],
  papers: [
    { key: 'projects', label: '论文', icon: 'file-text', path: '/papers' },
    { key: 'search', label: '搜索', icon: 'search', path: '/search?module=papers' },
    { key: 'notifications', label: '通知', icon: 'bell', path: '/inbox/notifications' },
    { key: 'me', label: '我的', icon: 'person', path: '/me' },
  ],
  mail: [
    { key: 'inbox', label: '邮件', icon: 'mail', path: '/mail' },
    { key: 'search', label: '搜索', icon: 'search', path: '/search?module=blog' },
    { key: 'notifications', label: '通知', icon: 'bell', path: '/inbox/notifications' },
    { key: 'me', label: '我的', icon: 'person', path: '/me' },
  ],
  messages: [
    { key: 'inbox', label: '私信', icon: 'messages', path: '/inbox' },
    { key: 'notifications', label: '通知', icon: 'bell', path: '/inbox/notifications' },
    { key: 'contacts', label: '联系人', icon: 'person', path: '/inbox/contacts' },
    { key: 'me', label: '设置', icon: 'settings', path: '/inbox/me' },
  ],
  studio: [
    { key: 'content', label: '内容', icon: 'library', path: '/studio' },
    { key: 'drafts', label: '草稿', icon: 'notes', path: '/studio?tab=drafts' },
    { key: 'subscriptions', label: '数据', icon: 'antenna', path: '/studio?tab=analytics' },
    { key: 'me', label: '设置', icon: 'person', path: '/me' },
  ],
}
