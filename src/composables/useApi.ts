import { useApiUrl } from "./useApiUrl";

export { useApiUrl, useApiWebSocketUrl, useWebSocketUrl } from "./useApiUrl";

export function useApi() {
	const apiUrl = useApiUrl();
	const publicRSSURL = (path: string) => {
		const value = `${apiUrl}${path}`;
		if (/^https?:\/\//.test(value) || typeof window === "undefined") return value;
		return new URL(value, window.location.origin).toString();
	};
	const discussionTarget = (kind: string, resourceId: string) =>
		`${apiUrl}/discussions/${encodeURIComponent(kind)}/${encodeURIComponent(resourceId)}`;

	return {
		url: apiUrl,
		v1: {
			url: apiUrl,
			uploads: `${apiUrl}/uploads`,
			music: {
				artists: `${apiUrl}/music/artists`,
				artist: (id: string) => `${apiUrl}/music/artists/${id}`,
				albums: `${apiUrl}/music/albums`,
				album: (id: string) => `${apiUrl}/music/albums/${id}`,
				songs: `${apiUrl}/music/songs`,
				song: (id: string) => `${apiUrl}/music/songs/${id}`,
			},
			forum: {
				categories: `${apiUrl}/forum/categories`,
				moderators: `${apiUrl}/forum/moderation/moderators`,
				moderator: (id: string) => `${apiUrl}/forum/moderation/moderators/${id}`,
				reports: `${apiUrl}/forum/moderation/reports`,
				resolveReport: (id: string) =>
					`${apiUrl}/forum/moderation/reports/${id}/resolve`,
				userActions: `${apiUrl}/forum/moderation/user-actions`,
				applyUserAction: (id: string) =>
					`${apiUrl}/forum/moderation/users/${id}/actions`,
				moderationUsers: `${apiUrl}/forum/moderation/users`,
				groups: `${apiUrl}/forum/groups`,
				group: (id: string) => `${apiUrl}/forum/groups/${id}`,
				groupMember: (groupId: string, userId: string) =>
					`${apiUrl}/forum/groups/${groupId}/members/${userId}`,
				categoryPermissions: `${apiUrl}/forum/category-permissions`,
				categoryPermission: (id: string) =>
					`${apiUrl}/forum/category-permissions/${id}`,
				trustMe: `${apiUrl}/forum/trust/me`,
				userTrust: (userId: string) =>
					`${apiUrl}/forum/trust/users/${encodeURIComponent(userId)}`,
				evaluateUserTrust: (userId: string) =>
					`${apiUrl}/forum/trust/users/${encodeURIComponent(userId)}/evaluate`,
			},
		},
		music: {
			albumRevisions: (id: number | string) => `${apiUrl}/albums/${id}/revisions`,
			albumRevision: (id: number | string, version: number | string) =>
				`${apiUrl}/albums/${id}/revisions/${version}`,
			albumRevert: (id: number | string, version: number | string) =>
				`${apiUrl}/albums/${id}/revisions/${version}/revert`,
			albumEntryStatus: (id: number | string) =>
				`${apiUrl}/albums/${id}/entry-status`,
			albumProtection: (id: number | string) =>
				`${apiUrl}/albums/${id}/protection`,
			artistEntryStatus: (id: number | string) =>
				`${apiUrl}/artists/${id}/entry-status`,
			adminMusicReview: `${apiUrl}/admin/music/entries`,
			adminMusicQuality: `${apiUrl}/admin/music/quality`,
		},

		blog: {
			channels: `${apiUrl}/blog/channels`,
			channel: (id: number | string) => `${apiUrl}/blog/channels/${id}`,
			channelEnsureDefault: `${apiUrl}/blog/channels/ensure-default`,
			channelCollections: (id: number | string) =>
				`${apiUrl}/blog/channels/${id}/collections`,
			channelBySlug: (slug: string) => `${apiUrl}/blog/channels/slug/${slug}`,
			channelCollectionsBySlug: (slug: string) =>
				`${apiUrl}/blog/channels/slug/${slug}/collections`,
			collections: `${apiUrl}/blog/collections`,
			collection: (id: number | string) => `${apiUrl}/blog/collections/${id}`,

			posts: `${apiUrl}/blog/posts`,
			search: `${apiUrl}/blog/search`,
			recommendPosts: `${apiUrl}/blog/recommend/posts`,
			recommendationFeedback: `${apiUrl}/blog/recommendation-feedback`,
			recommendationFeedbackItem: (id: number | string) =>
				`${apiUrl}/blog/recommendation-feedback/${id}`,
			recommendationPreference: `${apiUrl}/blog/recommendation-preference`,
			recommendationData: `${apiUrl}/blog/recommendation-data`,
			digest: `${apiUrl}/blog/digest`,
			relatedPosts: (id: number | string) => `${apiUrl}/blog/posts/${id}/related`,
			post: (id: number | string) => `${apiUrl}/blog/posts/${id}`,
			postPublicTags: (id: number | string) => `${apiUrl}/blog/posts/${id}/public-tags`,
			postPublicTag: (id: number | string, tagId: number | string) => `${apiUrl}/blog/posts/${id}/public-tags/${tagId}`,
			postReports: (id: number | string) => `${apiUrl}/blog/posts/${id}/reports`,
			postAppeals: (id: number | string) => `${apiUrl}/blog/posts/${id}/appeals`,
			adminPostReports: `${apiUrl}/blog/admin/post-reports`,
			adminPostReportModeration: (reportId: string) =>
				`${apiUrl}/blog/admin/post-reports/${encodeURIComponent(reportId)}/moderation`,
			postRating: (id: number | string) => `${apiUrl}/blog/posts/${id}/rating`,
			postPublish: (id: number | string) => `${apiUrl}/blog/posts/${id}/publish`,
			postUnpublish: (id: number | string) =>
				`${apiUrl}/blog/posts/${id}/unpublish`,
			postPin: (id: number | string) => `${apiUrl}/blog/posts/${id}/pin`,
			postUnpin: (id: number | string) => `${apiUrl}/blog/posts/${id}/unpin`,
			postVersions: (id: number | string) => `${apiUrl}/blog/posts/${id}/versions`,
			postExport: (id: number | string) => `${apiUrl}/blog/posts/${id}/export`,
			postVersionRestore: (id: number | string, version: number) =>
				`${apiUrl}/blog/posts/${id}/versions/${version}/restore`,
			draft: `${apiUrl}/blog/drafts`,
			drafts: `${apiUrl}/blog/posts/drafts`,
			collectionPostOrder: (id: number | string) =>
				`${apiUrl}/blog/collections/${id}/posts/order`,
			uploadImage: `${apiUrl}/blog/upload-image`,
			markdownImport: `${apiUrl}/blog/imports/markdown`,
			markdownImportDetails: (id: number | string) =>
				`${apiUrl}/blog/imports/markdown/${id}`,
			markdownImportConfirm: (id: number | string) =>
				`${apiUrl}/blog/imports/markdown/${id}/confirm`,

			shortNotes: `${apiUrl}/short-notes`,
			shortNoteTrendingTopics: `${apiUrl}/short-notes/topics/trending`,
			shortNote: (id: number | string) => `${apiUrl}/short-notes/${id}`,
			shortNoteLike: (id: number | string) => `${apiUrl}/short-notes/${id}/like`,
			shortNoteVote: (id: number | string) => `${apiUrl}/short-notes/${id}/vote`,
			shortNoteComments: (id: number | string) =>
				`${apiUrl}/discussions/short_note/${encodeURIComponent(id)}/comments`,

			comments: (id: number | string) =>
				`${apiUrl}/discussions/blog_post/${encodeURIComponent(id)}/comments`,
			postComments: (id: number | string) =>
				`${apiUrl}/discussions/blog_post/${encodeURIComponent(id)}/comments`,

			likes: `${apiUrl}/blog/likes`,
			postLikesCount: (id: number | string) =>
				`${apiUrl}/blog/posts/${id}/likes/count`,

			bookmarkFolders: `${apiUrl}/blog/bookmark-folders`,
			bookmarkFolder: (id: number | string) =>
				`${apiUrl}/blog/bookmark-folders/${id}`,
			bookmarks: `${apiUrl}/blog/bookmarks`,
			bookmark: (id: number | string) => `${apiUrl}/blog/bookmarks/${id}`,
		},

		studio: {
			state: `${apiUrl}/studio/state`,
			channels: `${apiUrl}/studio/channels`,
			channel: (id: string) => `${apiUrl}/studio/channels/${id}`,
			dashboard: `${apiUrl}/studio/dashboard`,
			calendar: `${apiUrl}/studio/calendar`,
			goals: `${apiUrl}/studio/goals`,
			goalCycles: `${apiUrl}/studio/goals/cycles`,
			goalCycleGoals: (id: string) => `${apiUrl}/studio/goals/cycles/${id}/goals`,
			goal: (id: string) => `${apiUrl}/studio/goals/${id}`,
			goalActions: (id: string) => `${apiUrl}/studio/goals/${id}/actions`,
			goalAction: (id: string) => `${apiUrl}/studio/goals/actions/${id}`,
			goalReview: (id: string) => `${apiUrl}/studio/goals/cycles/${id}/review`,
			contents: (module: "blog" | "podcast" | "video") =>
				`${apiUrl}/studio/${module}/contents`,
			unifiedContents: `${apiUrl}/studio/contents`,
			unifiedCollections: `${apiUrl}/studio/collections`,
			unifiedCollection: (id: string) => `${apiUrl}/studio/collections/${id}`,
			unifiedCollectionContents: (id: string) =>
				`${apiUrl}/studio/collections/${id}/contents`,
			unifiedCollectionCandidates: (id: string) =>
				`${apiUrl}/studio/collections/${id}/candidates`,
			unifiedCollectionContent: (id: string, contentId: string) =>
				`${apiUrl}/studio/collections/${id}/contents/${contentId}`,
			reorderUnifiedCollectionContents: (id: string) =>
				`${apiUrl}/studio/collections/${id}/contents/order`,
			collections: (module: "blog" | "podcast" | "video") =>
				`${apiUrl}/studio/${module}/collections`,
			collection: (module: "blog" | "podcast" | "video", id: string) =>
				`${apiUrl}/studio/${module}/collections/${id}`,
			reorderCollectionContents: (
				module: "blog" | "podcast" | "video",
				id: string,
			) => `${apiUrl}/studio/${module}/collections/${id}/contents/order`,
			resolveCollectionConflict: (
				module: "blog" | "podcast" | "video",
				id: string,
			) => `${apiUrl}/studio/${module}/contents/${id}/collection`,
			resolveCollectionConflicts: (module: "blog" | "podcast" | "video") =>
				`${apiUrl}/studio/${module}/contents/collections/resolve`,
			analytics: (module: "blog" | "podcast" | "video") =>
				`${apiUrl}/studio/${module}/analytics`,
			interactions: (module: "blog" | "podcast" | "video") =>
				`${apiUrl}/studio/${module}/interactions`,
			interactionStates: (module: "blog" | "podcast" | "video") =>
				`${apiUrl}/studio/${module}/interactions/states`,
			interactionState: (module: "blog" | "podcast" | "video", id: string) =>
				`${apiUrl}/studio/${module}/interactions/${id}/state`,
			replyTemplates: `${apiUrl}/studio/reply-templates`,
			replyTemplate: (id: string) => `${apiUrl}/studio/reply-templates/${id}`,
			settings: (module: "blog" | "podcast" | "video") =>
				`${apiUrl}/studio/${module}/settings`,
			share: (module: "blog" | "podcast" | "video", id: string) =>
				`${apiUrl}/studio/${module}/contents/${id}/share`,
		},

		content: {
			events: `${apiUrl}/content/events`,
			progress: `${apiUrl}/content/progress`,
			progressItem: (module: "blog" | "podcast" | "video", id: string) =>
				`${apiUrl}/content/progress/${module}/${id}`,
			continue: `${apiUrl}/content/continue`,
			notificationPreferences: `${apiUrl}/content/notification-preferences`,
			schedule: (module: "blog" | "podcast" | "video", id: string) =>
				`${apiUrl}/content/${module}/${id}/schedule`,
		},

		interactions: {
			blogLikes: `${apiUrl}/blog/likes`,
			blogPostComments: (postId: number | string) =>
				`${apiUrl}/discussions/blog_post/${encodeURIComponent(postId)}/comments`,
			blogComment: (commentId: number | string) =>
				`${apiUrl}/comments/${encodeURIComponent(commentId)}`,
			shortNoteComments: (noteId: number | string) =>
				`${apiUrl}/discussions/short_note/${noteId}/comments`,
			forumTopicLike: (topicId: number | string) =>
				`${apiUrl}/forum/topics/${topicId}/like`,
			forumTopicComments: (topicId: number | string) =>
				`${apiUrl}/discussions/forum_topic/${topicId}/comments`,
			forumComment: (commentId: number | string) =>
				`${apiUrl}/comments/${commentId}`,
			videoComments: (videoId: number | string) =>
				`${apiUrl}/discussions/video/${videoId}/comments`,
			videoComment: (commentId: number | string) =>
				`${apiUrl}/comments/${commentId}`,
		},

		auth: {
			register: `${apiUrl}/auth/register`,
			login: `${apiUrl}/auth/login`,
			session: `${apiUrl}/auth/session`,
			checkEmail: `${apiUrl}/auth/check-email`,
			checkUsername: `${apiUrl}/auth/check-username`,
			sendVerification: `${apiUrl}/auth/send-verification`,
			verifyEmail: `${apiUrl}/auth/verify-email`,
			passwordResetSendCode: `${apiUrl}/auth/password-reset/send-code`,
			passwordReset: `${apiUrl}/auth/password-reset`,
			onboardingComplete: `${apiUrl}/auth/onboarding/complete`,
			onboardingRecommendations: `${apiUrl}/feed/onboarding/recommendations`,
		},

		guidelines: {
			list: `${apiUrl}/guidelines`,
			detail: (slug: string, version = 0) => `${apiUrl}/guidelines/${encodeURIComponent(slug)}${version ? `?version=${version}` : ''}`,
			log: (cursor = '') => `${apiUrl}/moderation-log${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
		},

		settings: {
			publicSiteAccess: `${apiUrl}/settings/public/site-access`,
			siteAccess: `${apiUrl}/settings/site-access`,
		},

		moderation: {
			appeals: `${apiUrl}/moderation/appeals`,
			moderated: `${apiUrl}/moderation/appeals/moderated`,
		},

		admin: {
			siteAccess: `${apiUrl}/admin/site-access`,
			announcements: `${apiUrl}/admin/announcements`,
			clientErrorsSummary: `${apiUrl}/admin/client-errors/summary`,
			contentGuardRules: `${apiUrl}/admin/content-guard/rules`,
			contentGuardRule: (id: string) => `${apiUrl}/admin/content-guard/rules/${encodeURIComponent(id)}`,
			monthlyStats: (months = 6) => `${apiUrl}/admin/stats/monthly?months=${months}`,
			moderation: {
				queue: (params: { kind?: string; cursor?: string; pageSize?: number } = {}) => {
					const query = new URLSearchParams()
					if (params.kind) query.set('kind', params.kind)
					if (params.cursor) query.set('cursor', params.cursor)
					if (params.pageSize) query.set('page_size', String(params.pageSize))
					const text = query.toString()
					return `${apiUrl}/admin/moderation/queue${text ? `?${text}` : ''}`
				},
				counts: `${apiUrl}/admin/moderation/counts`,
				batch: `${apiUrl}/admin/moderation/batch`,
				stats: `${apiUrl}/admin/moderation/stats`,
				footprint: (userId: string) => `${apiUrl}/admin/moderation/users/${encodeURIComponent(userId)}/footprint`,
				appeals: (kind = '') => `${apiUrl}/admin/moderation/appeals${kind ? `?kind=${encodeURIComponent(kind)}` : ''}`,
				appealCounts: `${apiUrl}/admin/moderation/appeals/counts`,
				resolveAppeal: (kind: string, appealId: string) =>
					`${apiUrl}/admin/moderation/appeals/${encodeURIComponent(kind)}/${encodeURIComponent(appealId)}/resolve`,
				resolve: (kind: string, reportId: string) =>
					`${apiUrl}/admin/moderation/queue/${encodeURIComponent(kind)}/${encodeURIComponent(reportId)}/resolve`,
			},
			feed: {
				sources: `${apiUrl}/admin/feed/sources`,
				source: (sourceId: number | string) =>
					`${apiUrl}/admin/feed/sources/${sourceId}`,
				sourceImpact: (sourceId: number | string) =>
					`${apiUrl}/admin/feed/sources/${sourceId}/impact`,
				sourceDiagnostics: (sourceId: number | string) =>
					`${apiUrl}/admin/feed/sources/${sourceId}/diagnostics`,
				onboardingRecommendations: `${apiUrl}/admin/feed/onboarding/recommendations`,
				onboardingRecommendation: (recommendationId: number | string) =>
					`${apiUrl}/admin/feed/onboarding/recommendations/${recommendationId}`,
				opmlImport: `${apiUrl}/feed/sources/opml/import`,
				opmlRetryImport: `${apiUrl}/feed/sources/retry-import`,
				opmlExport: `${apiUrl}/feed/sources/opml/export`,
			},
			feedFulltext: {
				health: `${apiUrl}/admin/feed/fulltext/health`,
				settings: `${apiUrl}/admin/feed/fulltext/settings`,
				crawl: `${apiUrl}/admin/feed/fulltext/crawl`,
				sources: `${apiUrl}/admin/feed/fulltext/sources`,
				source: (sourceId: number | string) =>
					`${apiUrl}/admin/feed/fulltext/sources/${sourceId}`,
				items: `${apiUrl}/admin/feed/fulltext/items`,
				sourceSettings: (sourceId: number | string) =>
					`${apiUrl}/admin/feed/fulltext/sources/${sourceId}/settings`,
				syncSource: (sourceId: number | string) =>
					`${apiUrl}/admin/feed/fulltext/sources/${sourceId}/sync`,
				retryItem: (itemId: number | string) =>
					`${apiUrl}/admin/feed/fulltext/items/${itemId}/retry`,
			},
		},

		reputation: {
			user: (userId: string) =>
				`${apiUrl}/reputation/users/${encodeURIComponent(userId)}`,
			blogPost: (postId: string) =>
				`${apiUrl}/reputation/blog/posts/${encodeURIComponent(postId)}`,
			runs: `${apiUrl}/reputation/runs`,
		},

		debate: {
			protection: (id: string) =>
				`${apiUrl}/debate/topics/${encodeURIComponent(id)}/protection`,
		},

		site: {
			access: `${apiUrl}/site/access`,
			resolve: (handle: string) =>
				`${apiUrl}/site/resolve/${encodeURIComponent(handle)}`,
		},

		users: {
			search: `${apiUrl}/users/search`,
			me: `${apiUrl}/users/me`,
			settings: `${apiUrl}/users/me`, // profile update (display_name, bio, etc)
			meSettings: `${apiUrl}/users/me/settings`,
			profile: (username: string) => `${apiUrl}/users/by-username/${username}`,
			roles: `${apiUrl}/users/roles`,
			role: (userUuid: string) => `${apiUrl}/users/${userUuid}/role`,
			follow: (userUuid: string) => `${apiUrl}/users/${userUuid}/follow`,
			followers: (userUuid: string) => `${apiUrl}/users/${userUuid}/followers`,
			following: (userUuid: string) => `${apiUrl}/users/${userUuid}/following`,
			blocked: `${apiUrl}/users/blocked`,
			block: (userUuid: string) => `${apiUrl}/users/${userUuid}/block`,
		},

		feed: {
			subscriptions: `${apiUrl}/feed/subscriptions`,
			subscription: (id: number) => `${apiUrl}/feed/subscriptions/${id}`,
			itemRating: (id: number | string) => `${apiUrl}/feed/items/${id}/rating`,
			timeline: `${apiUrl}/feed/timeline`,
			sourceTimeline: `${apiUrl}/feed/timeline`,
			explore: `${apiUrl}/feed/explore`,
			exploreSources: `${apiUrl}/feed/explore/sources`,
		},

		rss: {
			user: (username: string) =>
				publicRSSURL(`/rss/users/${encodeURIComponent(username)}.xml`),
			channel: (slug: string) =>
				publicRSSURL(`/rss/channels/${encodeURIComponent(slug)}.xml`),
			collection: (id: string) =>
				publicRSSURL(`/rss/collections/${encodeURIComponent(id)}.xml`),
		},

		notifications: {
			list: `${apiUrl}/notifications`,
			unreadCount: `${apiUrl}/notifications/unread-count`,
			unreadCounts: `${apiUrl}/notifications/unread-counts`,
			weekly: (week?: string) =>
				`${apiUrl}/notifications/weekly${week ? `?week=${encodeURIComponent(week)}` : ""}`,
			markRead: (id: string) => `${apiUrl}/notifications/${id}/read`,
			markCategoryRead: (category: string) =>
				`${apiUrl}/notifications/read-all?category=${encodeURIComponent(category)}`,
			markAllRead: `${apiUrl}/notifications/read-all`,
			preferences: `${apiUrl}/notifications/preferences`,
			mutes: `${apiUrl}/notifications/mutes`,
			pushConfig: `${apiUrl}/notifications/push/config`,
			pushSubscriptions: `${apiUrl}/notifications/push/subscriptions`,
			pushTest: `${apiUrl}/notifications/push/test`,
			digestPreference: `${apiUrl}/notifications/digest-preference`,
		},

		comments: {
			roots: (kind: string, resourceId: string) =>
				`${discussionTarget(kind, resourceId)}/comments`,
			replies: (rootId: string) =>
				`${apiUrl}/comments/${encodeURIComponent(rootId)}/replies`,
			comment: (commentId: string) =>
				`${apiUrl}/comments/${encodeURIComponent(commentId)}`,
			like: (commentId: string) =>
				`${apiUrl}/comments/${encodeURIComponent(commentId)}/like`,
			report: (commentId: string) =>
				`${apiUrl}/comments/${encodeURIComponent(commentId)}/report`,
			mark: (kind: string, resourceId: string) =>
				`${discussionTarget(kind, resourceId)}/pinned-comment`,
			reports: `${apiUrl}/admin/comment-reports`,
			moderation: (commentId: string) =>
				`${apiUrl}/admin/comments/${encodeURIComponent(commentId)}/moderation`,
			mentionUsers: `${apiUrl}/users/search`,
			upload: `${apiUrl}/uploads`,
		},

		videos: {
			list: `${apiUrl}/videos`,
			create: `${apiUrl}/videos`,
			get: (id: string) => `${apiUrl}/videos/${id}`,
			update: (id: string) => `${apiUrl}/videos/${id}`,
			delete: (id: string) => `${apiUrl}/videos/${id}`,
			reprocess: (id: string) => `${apiUrl}/videos/${id}/reprocess`,
			uploadVideo: `${apiUrl}/videos/upload-video`,
			uploadCover: `${apiUrl}/videos/upload-cover`,
			incrementView: (id: string) => `${apiUrl}/videos/${id}/view`,
			recommended: (id: string) => `${apiUrl}/videos/${id}/recommended`,
			bookmarks: `${apiUrl}/videos/bookmarks`,
			bookmark: (id: string) => `${apiUrl}/videos/bookmarks/${id}`,
			comments: (id: string) =>
				`${apiUrl}/discussions/video/${encodeURIComponent(id)}/comments`,
			comment: (commentId: string) =>
				`${apiUrl}/comments/${encodeURIComponent(commentId)}`,
		},

		podcast: {
			episodes: `${apiUrl}/podcast/episodes`,
			episode: (id: string) => `${apiUrl}/podcast/episodes/${id}`,
			playback: (id: string) => `${apiUrl}/podcast/episodes/${id}/playback`,
			showEpisodes: (channelSlug: string) =>
				`${apiUrl}/podcast/shows/${channelSlug}/episodes`,
			bookmarks: `${apiUrl}/podcast/bookmarks`,
			bookmark: (id: string) => `${apiUrl}/podcast/bookmarks/${id}`,
			showBookmarks: `${apiUrl}/podcast/show-bookmarks`,
			showBookmark: (id: string) => `${apiUrl}/podcast/show-bookmarks/${id}`,
			comments: (id: string) =>
				`${discussionTarget("podcast_episode", id)}/comments`,
			comment: (id: string) => `${apiUrl}/comments/${encodeURIComponent(id)}`,
			uploadAudio: `${apiUrl}/podcast/upload-audio`,
			uploadCover: `${apiUrl}/podcast/upload-cover`,
		},
	};
}
