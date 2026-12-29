import type { Ref } from "vue";
import type { RepeatMode } from "@/types";
import { type Song, fetchSongById } from "@/entities/music";
import { reportError } from "@/utils/logger";
import {
	compactPlaybackSong,
	CURRENT_PLAYBACK_STATE_VERSION,
	hasPlayableAudio,
	isPlaybackProgressStale,
	isPlaybackStateExpired,
	normalizePlaybackSong,
	playbackItemKey,
	resolveSongDurationSec,
	sanitizeResumePosition,
	type PersistedPlaybackState,
} from "@/utils/playerState";
import { isMusicSong } from "./progress";
import type { PlaybackMode } from "./queue";

const THROTTLE_SAVE_INTERVAL_MS = 2500;

export interface PlayerPersistenceDeps {
	currentSong: Ref<Song | null>;
	queue: Ref<Song[]>;
	currentAlbum: Ref<Song[] | null>;
	currentTime: Ref<number>;
	duration: Ref<number>;
	volume: Ref<number>;
	lastNonZeroVolume: Ref<number>;
	isPlaying: Ref<boolean>;
	isShuffled: Ref<boolean>;
	repeatMode: Ref<RepeatMode>;
	playbackMode: Ref<PlaybackMode>;
	getAudio: () => HTMLAudioElement | null;
	resolvePlaybackAudioUrl: (url: string) => string;
}

export function createPlayerPersistence(deps: PlayerPersistenceDeps) {
	const {
		currentSong,
		queue,
		currentAlbum,
		currentTime,
		duration,
		volume,
		lastNonZeroVolume,
		isPlaying,
		isShuffled,
		repeatMode,
		playbackMode,
		getAudio,
		resolvePlaybackAudioUrl,
	} = deps;

	let playbackProgressSaveTimer: ReturnType<typeof setTimeout> | null = null;
	let lastPlaybackStateSavedAt = 0;

	const savePlaybackState = () => {
		if (typeof localStorage === "undefined") return;

		try {
			if (!currentSong.value) {
				localStorage.removeItem("playbackState");
				return;
			}

			const audio = getAudio();
			const state: PersistedPlaybackState = {
				version: CURRENT_PLAYBACK_STATE_VERSION,
				savedAt: Date.now(),
				song: compactPlaybackSong(currentSong.value),
				queue: queue.value.map(compactPlaybackSong),
				currentTime: audio?.currentTime ?? currentTime.value,
				duration:
					audio && Number.isFinite(audio.duration) && audio.duration > 0
						? audio.duration
						: duration.value > 0
							? duration.value
							: resolveSongDurationSec(currentSong.value),
				volume: volume.value,
				isShuffled: isShuffled.value,
				repeatMode: repeatMode.value,
				playbackMode: playbackMode.value,
			};

			localStorage.setItem("playbackState", JSON.stringify(state));
			lastPlaybackStateSavedAt = Date.now();
		} catch (error) {
			reportError(error, "Failed to persist playback state:");
		}
	};

	const schedulePlaybackStateSave = (immediate = false) => {
		const now = Date.now();
		if (immediate || now - lastPlaybackStateSavedAt >= THROTTLE_SAVE_INTERVAL_MS) {
			if (playbackProgressSaveTimer !== null) {
				clearTimeout(playbackProgressSaveTimer);
				playbackProgressSaveTimer = null;
			}
			savePlaybackState();
			return;
		}

		if (playbackProgressSaveTimer === null) {
			playbackProgressSaveTimer = setTimeout(() => {
				playbackProgressSaveTimer = null;
				savePlaybackState();
			}, 1000);
		}
	};

	const restorePlaybackState = () => {
		if (typeof localStorage === "undefined") return;

		const savedState = localStorage.getItem("playbackState");
		if (!savedState) return;

		try {
			const state = JSON.parse(savedState) as PersistedPlaybackState;
			if (isPlaybackStateExpired(state)) {
				localStorage.removeItem("playbackState");
				return;
			}

			const restoredVol = typeof state.volume === "number" ? state.volume : 1;
			volume.value = restoredVol;
			if (restoredVol > 0) {
				lastNonZeroVolume.value = restoredVol;
			}
			isShuffled.value = Boolean(state.isShuffled);
			repeatMode.value = (state.repeatMode as RepeatMode) || "all";
			playbackMode.value = (state.playbackMode as PlaybackMode) || "loop";

			const restoredSong = hasPlayableAudio(state.song)
				? normalizePlaybackSong(state.song!, resolvePlaybackAudioUrl)
				: null;
			const restoredQueue = Array.isArray(state.queue)
				? state.queue.filter(hasPlayableAudio).map((song) => normalizePlaybackSong(song, resolvePlaybackAudioUrl))
				: restoredSong
					? [restoredSong]
					: [];
			if (restoredSong && !restoredQueue.some((song) => playbackItemKey(song) === playbackItemKey(restoredSong))) {
				restoredQueue.unshift(restoredSong);
			}

			const songDuration =
				resolveSongDurationSec(restoredSong) ||
				(typeof state.duration === "number" && Number.isFinite(state.duration) && state.duration > 0
					? state.duration
					: 0);

			const isPodcast = restoredSong?.source_type === "podcast_episode";
			let targetProgress = typeof state.currentTime === "number" ? state.currentTime : 0;

			// 如果普通歌曲进度超过 24 小时，进度归零
			if (!isPodcast && isPlaybackProgressStale(state)) {
				targetProgress = 0;
			} else {
				targetProgress = sanitizeResumePosition(targetProgress, songDuration, isPodcast);
			}

			currentTime.value = targetProgress;
			currentSong.value = restoredSong;
			queue.value = restoredQueue;
			currentAlbum.value = null;
			isPlaying.value = false;
			duration.value = songDuration;

			if (restoredSong && songDuration === 0 && !isPodcast && isMusicSong(restoredSong)) {
				const targetSongId = String(restoredSong.source_id || restoredSong.id);
				const expectedKey = playbackItemKey(restoredSong);
				if (targetSongId) {
					void fetchSongById(targetSongId)
						.then((fresh) => {
							if (!fresh) return;
							const freshDuration = resolveSongDurationSec(fresh);
							if (freshDuration <= 0) return;
							const active = currentSong.value;
							if (!active || playbackItemKey(active) !== expectedKey) return;
							if (duration.value <= 0) {
								duration.value = freshDuration;
							}
							if (!isPlaying.value) {
								currentTime.value = sanitizeResumePosition(currentTime.value, freshDuration, false);
							}
							if (resolveSongDurationSec(active) <= 0) {
								currentSong.value = { ...active, duration: freshDuration };
							}
							schedulePlaybackStateSave(false);
						})
						.catch(() => undefined);
				}
			}
		} catch (error) {
			reportError(error, "Failed to restore playback state:");
		}
	};

	return {
		savePlaybackState,
		schedulePlaybackStateSave,
		restorePlaybackState,
	};
}
