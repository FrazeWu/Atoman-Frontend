import { apiRequestEnvelope } from '@/api/client'
import { useApiUrl } from '@/composables/useApiUrl'

export interface LocalizedMovieTitle { title:string; provider:'zhwiki'|'bangumi'; source_url:string; license:string }
export interface Movie { localized_title?: LocalizedMovieTitle; id: string; kind: 'movie' | 'tv'; title: string; original_title?: string; description?: string; release_year?: number; release_date?: string; runtime_minutes?: number; original_language?: string; poster_url?: string; genres?: string[]; countries?: string[] }
export interface Person { id: string; name: string; original_name?: string; biography?: string; portrait_url?: string; works?: Movie[] }
export interface BangumiSubject {bangumi_id:number;title:string;original_title?:string;match_status:'work_match'|'series_reference';release_date?:string;episode_count:number;credit_count:number;season_id?:string;source_url:string;license:string}
export interface BangumiEpisode {bangumi_id:number;sort:number;episode_type:number;title:string;original_title?:string;airdate?:string;runtime_minutes?:number;episode_id?:string}
export interface BangumiCredit {person_id:number;name:string;person_kind:number;position:number;character_id:number;role:string;character_name?:string;canonical_person_id?:string;source_url:string}
export interface BangumiDetails extends BangumiSubject {episodes:BangumiEpisode[];credits:BangumiCredit[];episode_total:number;credit_total:number;limit:number}
export interface Season { id: string; work_id: string; number: number; title?: string; description?: string; poster_url?: string; release_date?: string }
export interface SeasonWithEpisodes extends Season {episodes:Episode[];bangumi_source?:BangumiSubject;bangumi_episodes?:BangumiEpisode[]}
export interface Episode { id: string; number: number; title?: string; release_date?: string; runtime_minutes?: number }
export interface MovieSource { provider: "wikidata"|"aidb"|"imdb"|"tmdb"|"commons_poster"|"zhwiki_plot"|"wikidata_snapshot"; external_id: string; url: string; imported: boolean }
export interface Detail extends Movie { bangumi_subjects?: BangumiSubject[]; sources?: MovieSource[]; categories: { category: string }[]; aliases: {title: string}[]; credits: { id: string; person: Person; role: string; character?: string }[]; seasons: Season[] }
export interface Rating { target_id: string; rating_score: number; rating_count: number; weighted_rating_score: number | null; rating_active: boolean; minimum_rating_count: number; viewer_rating?: number }
export interface RankedMovie extends Rating { title: string; poster_url?: string; kind: string }
export interface Watch { work_id: string; status: 'want' | 'watching' | 'watched'; watched_on?: string; tags?: string[]; public: boolean; title?: string; poster_url?: string }
export interface Review { id: string; user_id: string; body: string; spoiler: boolean; public: boolean; updated_at: string }
export interface LongReview { content_id: string; title: string; summary: string; spoiler: boolean }
export interface MovieList { id: string; user_id: string; title: string; description?: string; public: boolean; work_ids?: string[] }
export type ListInput = Pick<MovieList,'title'|'description'|'public'|'work_ids'>
export interface MovieTag {name:string;count:number}
export interface Metadata { genres?:string[]; poster_url?:string; poster_credit?:string; title: string; original_title?: string; description?: string; release_date?: string; source?: string; base_revision?: string }
export interface Revision { id: string; version_number: number; status: string; is_current: boolean; metadata: Metadata; created_at: string }
export interface ExternalMovie { id: number; kind: 'movie'|'tv'; title: string; original_title: string; date: string; poster_url?: string }
export interface Proposal { id: string; content_id: string; content_snapshot: string; version_number: number; edit_summary: string; editor_id: string }
export interface Report {id: string; review_id: string; reason: string; status: string}
export interface Page<T> { items: T[]; total: number; limit?: number; offset?: number }
export async function movieRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await apiRequestEnvelope<T>(useApiUrl() + '/movies' + path, {
    method, cache: 'no-store',
    ...(body === undefined ? {} : { headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) }),
  })
  return response.data
}
export function movieQuery(params: Record<string, string|number|undefined>) {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== '') q.set(key, String(value)) })
  return '?' + q.toString()
}
export const workPath = (id: string) => '/movies/work/' + encodeURIComponent(id)
export const personPath = (id: string) => '/movies/person/' + encodeURIComponent(id)
export const listPath = (id: string) => '/movies/list/' + encodeURIComponent(id)
export const targetPath = (id: string, resource: string, kind: 'work'|'season' = 'work') => '/targets/' + encodeURIComponent(id) + '/' + resource + '?kind=' + kind
export const labels = { movie:'电影', series:'剧集', animation:'动画', documentary:'纪录片', variety:'综艺', other:'其他' } as const
export const genres: Record<string,string> = {action:'动作',adventure:'冒险',animation:'动画',comedy:'喜剧',crime:'犯罪',documentary:'纪录片',drama:'剧情',family:'家庭',fantasy:'奇幻',history:'历史',horror:'恐怖',music:'音乐',mystery:'悬疑',romance:'爱情',science_fiction:'科幻',thriller:'惊悚',war:'战争',western:'西部',reality:'真人秀',talk:'访谈'}


export const genreText = (value: string) => genres[value] || value
export const categoryText = (value: string) => (labels as Record<string,string>)[value] || value
export const movieCountryText = (value: string) => ({CN:'中国大陆',HK:'中国香港',MO:'中国澳门',TW:'中国台湾',SG:'新加坡',MY:'马来西亚',JP:'日本',KR:'韩国',US:'美国',GB:'英国',FR:'法国',DE:'德国',CA:'加拿大',AU:'澳大利亚',IN:'印度'} as Record<string,string>)[value] || value
export const movieLanguageText = (value: string) => ({zh:'汉语',cmn:'普通话',yue:'粤语',nan:'闽南语',hak:'客家话',wuu:'吴语',en:'英语',ja:'日语',ko:'韩语'} as Record<string,string>)[value] || value


export interface WatchStats {want:number;watching:number;watched:number;year_watched:number;rating_distribution:{score:number;count:number}[];genres:{genre:string;count:number}[]}
export interface PopularMovie extends Movie {rating_count:number}

// Source-localized names are a display layer; never modify canonical title fields.
export const movieDisplayTitle = (movie: Movie) => /[\u3400-\u9fff]/.test(movie.title) ? movie.title : movie.localized_title?.title || movie.title
export const movieAlternateTitle = (movie: Movie) => movieDisplayTitle(movie) !== movie.title ? movie.title : movie.localized_title?.title !== movie.title ? movie.localized_title?.title || '' : ''
