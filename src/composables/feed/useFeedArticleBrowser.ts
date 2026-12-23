import { computed, ref, type ComputedRef, type Ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { isStandaloneMobileApp } from "@/utils/appRuntime";
import { apiRequestResult } from "@/api/client";
import { useApiUrl } from "@/composables/useApi";
import { feedArticleRouteState } from "@/composables/feed/feedArticleRouteState";
import { useFeedSubscriptionState } from "@/composables/feed/useFeedSubscriptionState";
import { useAuthStore } from "@/stores/auth";
import { useFeedStore } from "@/stores/feed";
import type {
	FeedArticleSource,
	FeedItem,
	Subscription,
	TimelineItem,
} from "@/types";
import { looksLikeUrl } from "@/utils/feedTitles";
import { reportError } from "@/utils/logger";

interface FeedArticleBrowserOptions {
	visibleTimeline: ComputedRef<TimelineItem[]>;
	subscriptions: ComputedRef<Subscription[]>;
	focusedIndex: Ref<number>;
	itemKey: (item: TimelineItem) => string;
	feedItemActionIDs: (item: FeedItem) => string[];
}

const isFeedItemTimeline = (item: TimelineItem | null | undefined) =>
	item?.type === "feed_item" || item?.type === "project_update"

export function useFeedArticleBrowser({
	visibleTimeline,
	subscriptions,
	focusedIndex,
	itemKey,
	feedItemActionIDs,
}: FeedArticleBrowserOptions) {
	const authStore = useAuthStore();
	const feedStore = useFeedStore();
	const { resolveSubscriptionState, findSubscription, findHubMembership: findHubMembershipForSource, ensureSubscriptionState } = useFeedSubscriptionState();
	const apiURL = useApiUrl();
	const route = useRoute();
	const router = useRouter();
	const mobile = isStandaloneMobileApp();

	const showArticleSheet = ref(false);
	const selectedArticle = ref<TimelineItem | null>(null);
	const selectedArticleIndex = computed(() => {
		if (!selectedArticle.value) return -1;
		return visibleTimeline.value.findIndex(
			(item) => itemKey(item) === itemKey(selectedArticle.value!),
		);
	});
	const showSourceSheet = ref(false);
	const selectedArticleSource = computed<FeedArticleSource | null>(() => {
		const article = selectedArticle.value;
		if (!article) return null;
		if (article.type === "post") return postSource(article);
		if (isFeedItemTimeline(article) && article.feed_item)
			return feedItemSource(article.feed_item);
		return null;
	});
	const selectedSourceSnapshot = ref<FeedArticleSource | null>(null);
	const selectedSource = computed({
		get: () => selectedSourceSnapshot.value ? withSubscriptionState(selectedSourceSnapshot.value) : null,
		set: (source: FeedArticleSource | null) => { selectedSourceSnapshot.value = source; },
	});
	const sourceArticles = ref<TimelineItem[]>([]);
	const sourceArticlesLoading = ref(false);
	const sourceArticlesLoadingMore = ref(false);
	const sourceArticlesPage = ref(1);
	const sourceArticlesTotal = ref<number | null>(null);
	const sourceSearchQuery = ref("");
	const sourceSortMode = ref<"newest" | "oldest" | "title">("newest");
	const sourceArticlesHasMore = computed(
		() =>
			typeof sourceArticlesTotal.value === "number" &&
			sourceArticles.value.length < sourceArticlesTotal.value,
	);
	const sourceSubscribeBusy = ref(false);
	let sourceArticlesRequestSequence = 0;
	let sourceSearchTimer: ReturnType<typeof setTimeout> | null = null;

	const markReadOnOpen = (item: TimelineItem) => {
		if (
			!authStore.isAuthenticated ||
			!isFeedItemTimeline(item) ||
			!item.feed_item ||
			item.is_read
		)
			return;
		item.is_read = true;
		void (async () => {
			const success = await feedStore.markItemsRead(
				feedItemActionIDs(item.feed_item!),
			);
			if (success) {
				await feedStore.fetchSubscriptions();
				return;
			}
			item.is_read = false;
		})();
	};

	const openArticleSheet = (
		item: TimelineItem,
		index?: number,
		options: { replaceRoute?: boolean } = {},
	) => {
		if (index !== undefined) focusedIndex.value = index;
		if (!item.post && !item.feed_item) return;

		if (isFeedItemTimeline(item) && item.feed_item) {
			selectedArticle.value = item;
			showArticleSheet.value = true;
			const navigate = options.replaceRoute ? router.replace : router.push;
			void navigate({
				path: `/feed/item/${item.feed_item.id}`,
				state: feedArticleRouteState({
					article: item,
					articles: visibleTimeline.value,
					source: selectedArticleSource.value,
					sourceArticles: sourceArticles.value,
				}),
			});
			markReadOnOpen(item);
			return;
		}

		selectedArticle.value = item;
		if (mobile && item.post?.id) {
			void router.push(`/posts/post/${encodeURIComponent(String(item.post.id))}`);
			markReadOnOpen(item);
			return;
		}
		showArticleSheet.value = true;
		markReadOnOpen(item);
	};

	const openPreviousArticle = () => {
		if (selectedArticleIndex.value <= 0) return;
		const nextItem = visibleTimeline.value[selectedArticleIndex.value - 1];
		if (!nextItem) return;
		openArticleSheet(nextItem, selectedArticleIndex.value - 1, { replaceRoute: true });
	};

	const openNextArticle = () => {
		if (
			selectedArticleIndex.value < 0 ||
			selectedArticleIndex.value >= visibleTimeline.value.length - 1
		)
			return;
		const nextItem = visibleTimeline.value[selectedArticleIndex.value + 1];
		if (!nextItem) return;
		openArticleSheet(nextItem, selectedArticleIndex.value + 1, { replaceRoute: true });
	};

	const openSourceArticle = (item: TimelineItem) => {
		if (isFeedItemTimeline(item) && item.feed_item?.id) {
			selectedArticle.value = item;
			showArticleSheet.value = true;
			void router.push({
				path: `/feed/item/${encodeURIComponent(String(item.feed_item.id))}`,
				state: feedArticleRouteState({
					article: item,
					articles: sourceArticles.value,
					source: feedItemSource(item.feed_item),
					sourceArticles: sourceArticles.value,
				}),
			});
			markReadOnOpen(item);
			return;
		}
		selectedArticle.value = item;
		if (mobile && item.feed_item?.id) {
			void router.push(
				`/feed/item/${encodeURIComponent(String(item.feed_item.id))}`,
			);
			markReadOnOpen(item);
			return;
		}
		showArticleSheet.value = true;
		markReadOnOpen(item);
	};

	const findSubscriptionForSource = (source: FeedArticleSource) => {
		return findSubscription(source, subscriptions.value);
	};

	const withSubscriptionState = (
		source: FeedArticleSource,
	): FeedArticleSource => {
		return resolveSubscriptionState(source, subscriptions.value);
	};

	const sourceDisplayTitle = (
		source: FeedArticleSource,
		subscriptionTitle?: string,
	) => {
		const customTitle = subscriptionTitle?.trim();
		if (customTitle && !looksLikeUrl(customTitle)) return customTitle;

		const normalizedTitle = source.title?.trim();
		if (normalizedTitle) return normalizedTitle;
		if (customTitle) return customTitle;

		if (source.type === "external_rss") {
			const rssURL = source.rssUrl?.trim();
			if (rssURL) return rssURL;
		}

		return source.type === "external_rss" ? "RSS" : "未命名频道";
	};

	const postSource = (item: TimelineItem): FeedArticleSource | null => {
		if (item.type !== "post" || !item.post) return null;
		const channelID = item.post.channel_id || item.post.channel?.id;
		if (!channelID) return null;
		const source: FeedArticleSource = {
			type: "internal_channel",
			id: channelID,
			title: item.post.channel?.name || "",
			imageUrl: item.post.channel?.cover_url,
			subscribed: false,
		};
		const subscription = findSubscriptionForSource(source);
		const hubMembership = findHubMembershipForSource(source);
		return withSubscriptionState({
			...source,
			title: sourceDisplayTitle(source, subscription?.title || hubMembership?.title),
		});
	};

	const feedItemSource = (item: FeedItem): FeedArticleSource | null => {
		const sourceID = item.feed_source?.id || item.feed_source_id;
		if (!sourceID) return null;
		const source: FeedArticleSource = {
			type: "external_rss",
			id: sourceID,
			title: item.feed_source?.title || "",
			rssUrl: item.feed_source?.rss_url,
			imageUrl: item.feed_source?.cover_url,
			subscribed: false,
		};
		const subscription = findSubscriptionForSource(source);
		return withSubscriptionState({
			...source,
			title: sourceDisplayTitle(source, subscription?.title),
		});
	};

	const sourceTriggerLabel = (source: FeedArticleSource) =>
		`查看 ${source.title} 的所有文章`;

	const fetchSourceArticles = async (
		source: FeedArticleSource,
		options: { append?: boolean } = {},
	) => {
		const append = Boolean(options.append);
		const targetPage = append ? sourceArticlesPage.value + 1 : 1;
		const requestSequence = ++sourceArticlesRequestSequence;
		const usePublicSourceArchive =
			source.type === "external_rss" && Boolean(source.id);
		const sourceID = usePublicSourceArchive
			? source.id
			: source.subscriptionId || source.id;
		if (!sourceID) {
			if (requestSequence === sourceArticlesRequestSequence && !append) {
				sourceArticles.value = [];
				sourceArticlesTotal.value = 0;
			}
			return;
		}

		if (append) {
			sourceArticlesLoadingMore.value = true;
		} else {
			sourceArticlesLoading.value = true;
		}
		try {
			const params = new URLSearchParams({
				page: String(targetPage),
				page_size: "20",
			});
			if (usePublicSourceArchive) {
				params.set("feed_source_id", sourceID);
				params.set("sort", sourceSortMode.value);
				const q = sourceSearchQuery.value.trim();
				if (q) params.set("q", q);
			} else {
				params.set(
					source.subscriptionId ? "source_id" : "feed_source_id",
					sourceID,
				);
			}
			const headers: HeadersInit = authStore.isAuthenticated
				? { Authorization: `Bearer ${authStore.token}` }
				: {};
			const response = await apiRequestResult(
				`${apiURL}/feed/timeline?${params}`,
				{ headers },
			);
			if (requestSequence !== sourceArticlesRequestSequence) return;
			if (response.ok) {
				const incoming: TimelineItem[] = Array.isArray(response.data?.data)
					? response.data.data
					: [];
				if (append) {
					const seen = new Set(sourceArticles.value.map(itemKey));
					sourceArticles.value = [
						...sourceArticles.value,
						...incoming.filter((item) => !seen.has(itemKey(item))),
					];
				} else {
					sourceArticles.value = incoming;
				}
				sourceArticlesPage.value = targetPage;
				const total = response.data?.meta?.total ?? response.data?.total;
				sourceArticlesTotal.value =
					typeof total === "number" ? total : sourceArticles.value.length;
			} else if (!append) {
				sourceArticles.value = [];
				sourceArticlesTotal.value = 0;
			}
		} catch (error) {
			reportError(error);
			if (requestSequence === sourceArticlesRequestSequence && !append) {
				sourceArticles.value = [];
				sourceArticlesTotal.value = 0;
			}
		} finally {
			if (requestSequence === sourceArticlesRequestSequence) {
				sourceArticlesLoading.value = false;
				sourceArticlesLoadingMore.value = false;
			}
		}
	};

	const loadMoreSourceArticles = async () => {
		if (
			!selectedSource.value ||
			sourceArticlesLoading.value ||
			sourceArticlesLoadingMore.value
		)
			return;
		await fetchSourceArticles(selectedSource.value, { append: true });
	};

	const handleSourceSearchChange = (query: string) => {
		sourceSearchQuery.value = query;
		if (sourceSearchTimer) clearTimeout(sourceSearchTimer);
		const source = selectedSource.value;
		if (!source || source.type !== "external_rss") return;
		sourceSearchTimer = setTimeout(() => {
			void fetchSourceArticles(source);
		}, 250);
	};

	const handleSourceSortChange = (mode: "newest" | "oldest" | "title") => {
		sourceSortMode.value = mode;
		const source = selectedSource.value;
		if (!source || source.type !== "external_rss") return;
		void fetchSourceArticles(source);
	};

	const openSourceSheet = async (source: FeedArticleSource) => {
		if (mobile) {
			const sourceID = source.subscriptionId || source.id;
			await router.push({
				path: "/feed",
				query: { source_id: sourceID },
			});
			return;
		}
		if (sourceSearchTimer) {
			clearTimeout(sourceSearchTimer);
			sourceSearchTimer = null;
		}
		sourceSearchQuery.value = "";
		sourceSortMode.value = "newest";
		sourceArticlesPage.value = 1;
		sourceArticlesTotal.value = null;
		selectedSource.value = withSubscriptionState(source);
		sourceArticles.value = [];
		showSourceSheet.value = true;
		showArticleSheet.value = false;
		await fetchSourceArticles(selectedSource.value);
	};

	const openPostSourceSheet = async (item: TimelineItem) => {
		const source = postSource(item);
		if (source) await openSourceSheet(source);
	};

	const openFeedItemSourceSheet = async (item: FeedItem) => {
		const source = feedItemSource(item);
		if (source) await openSourceSheet(source);
	};

	const openSelectedArticleSource = async () => {
		const source = selectedArticleSource.value;
		if (source) await openSourceSheet(source);
	};

	const requireLoginForSubscription = (source: FeedArticleSource) => {
		if (authStore.isAuthenticated) return true;
		const query: Record<string, string | string[] | null | undefined> = {
			...route.query,
			subscribe_source_id: source.id,
			subscribe_source_type: source.type,
			subscribe_source_title: source.title,
		};
		if (source.rssUrl) query.subscribe_source_url = source.rssUrl;
		const returnPath = router.resolve({
			path: route.path || "/feed",
			query,
			hash: route.hash,
		}).fullPath;
		void router.push({ path: "/login", query: { redirect: returnPath } });
		return false;
	};

	const subscribeSelectedArticleSource = async () => {
		const source = selectedArticleSource.value;
		if (!source || !requireLoginForSubscription(source)) return;
		selectedSource.value = source;
		await subscribeSelectedSource();
	};

	const subscribeSelectedSource = async () => {
		if (
			!selectedSource.value ||
			selectedSource.value.subscribed ||
			sourceSubscribeBusy.value ||
			!authStore.isAuthenticated
		)
			return;

		sourceSubscribeBusy.value = true;
		try {
			if (!await ensureSubscriptionState() || selectedSource.value?.subscribed) return;
			let success = false;
			if (selectedSource.value.type === "internal_channel") {
				success = await feedStore.subscribeToChannel(selectedSource.value.id);
			} else if (
				selectedSource.value.type === "external_rss" &&
				selectedSource.value.rssUrl
			) {
				success = await feedStore.subscribeToRSS(
					selectedSource.value.rssUrl,
					selectedSource.value.title,
				);
			}
			if (!success) return;

			await Promise.all([
				feedStore.fetchSubscriptions(),
				feedStore.fetchGroups(),
				feedStore.fetchSubscriptionHubTree(),
			]);
			selectedSource.value = withSubscriptionState(selectedSource.value);
			await fetchSourceArticles(selectedSource.value);
		} finally {
			sourceSubscribeBusy.value = false;
		}
	};

	return {
		showArticleSheet,
		selectedArticle,
		selectedArticleIndex,
		selectedArticleSource,
		openSelectedArticleSource,
		subscribeSelectedArticleSource,
		showSourceSheet,
		selectedSource,
		sourceArticles,
		sourceArticlesLoading,
		sourceArticlesLoadingMore,
		sourceArticlesTotal,
		sourceArticlesHasMore,
		sourceSubscribeBusy,
		openArticleSheet,
		openPreviousArticle,
		openNextArticle,
		openSourceArticle,
		loadMoreSourceArticles,
		handleSourceSearchChange,
		handleSourceSortChange,
		postSource,
		feedItemSource,
		sourceTriggerLabel,
		openPostSourceSheet,
		openFeedItemSourceSheet,
		subscribeSelectedSource,
	};
}
