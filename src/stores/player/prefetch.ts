import type { Song } from "@/entities/music";
import {
	AudioPrefetcher,
	audioStartPrefetchBytes,
	audioStartPrefetchConcurrency,
} from "@/utils/audioEngine";
import { buildPrefetchCandidates } from "@/utils/playerQueue";
import { hasPlayableAudio, playbackItemKey } from "@/utils/playerState";

export interface PlayerPrefetchOptions {
	getCurrentSong: () => Song | null;
	getEffectiveQueue: () => Song[];
	getIsShuffled: () => boolean;
	resolveAudioUrl: (url: string) => string;
}

export function createPlayerPrefetcher(options: PlayerPrefetchOptions) {
	const audioPrefetcher = new AudioPrefetcher();
	let audioStartPrefetchKey: string | null = null;
	let currentSongStartCached = false;

	const resetAudioStartPrefetch = () => {
		audioPrefetcher.abortPending();
		audioStartPrefetchKey = null;
	};

	const reset = () => {
		currentSongStartCached = false;
		resetAudioStartPrefetch();
	};

	const isCurrentSongStartCached = () => currentSongStartCached;
	const markCurrentSongStartCached = (cached: boolean) => {
		currentSongStartCached = cached;
	};

	const prefetchQueueAudioStarts = () => {
		const current = options.getCurrentSong();
		const effectiveQueue = options.getEffectiveQueue();
		if (!current || effectiveQueue.length < 2) return;

		const currentKey = playbackItemKey(current);
		const queueKey = effectiveQueue
			.map(
				(song) =>
					`${playbackItemKey(song)}:${options.resolveAudioUrl(song.audio_url)}`,
			)
			.join("|");
		const prefetchKey = `${options.getIsShuffled() ? "shuffled" : "normal"}|${currentKey}|${queueKey}`;
		if (audioStartPrefetchKey === prefetchKey) return;

		resetAudioStartPrefetch();
		audioStartPrefetchKey = prefetchKey;
		const signal = audioPrefetcher.getAbortSignal();
		const urls = buildPrefetchCandidates(
			effectiveQueue,
			currentKey,
			options.resolveAudioUrl,
			hasPlayableAudio,
			audioPrefetcher.urls,
		);
		let nextUrlIndex = 0;
		const prefetch = async () => {
			while (!signal.aborted) {
				const url = urls[nextUrlIndex++];
				if (!url) return;
				try {
					const response = await fetch(url, {
						cache: "force-cache",
						headers: {
							Range: `bytes=0-${audioStartPrefetchBytes - 1}`,
						},
						signal,
					});
					if (response.status !== 206) {
						await response.body?.cancel();
						continue;
					}
					await response.arrayBuffer();
					audioPrefetcher.markPrefetched(url);
				} catch {
					// A failed background prefetch must not affect playback.
				}
			}
		};

		void Promise.all(
			Array.from(
				{ length: Math.min(audioStartPrefetchConcurrency, urls.length) },
				prefetch,
			),
		);
	};

	return {
		audioPrefetcher,
		prefetchQueueAudioStarts,
		resetAudioStartPrefetch,
		reset,
		isCurrentSongStartCached,
		markCurrentSongStartCached,
	};
}
