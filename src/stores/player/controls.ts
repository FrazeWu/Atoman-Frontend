import { computed, ref, type Ref } from "vue";
import { reportError } from "@/utils/logger";
import { computeActualVolume } from "@/utils/audioEngine";

const INITIAL_VOLUME = 0.6;

function readInitialVolume(): number {
	if (typeof localStorage === "undefined") return INITIAL_VOLUME;
	try {
		const saved = localStorage.getItem("playerVolume");
		if (saved !== null) {
			const val = parseFloat(saved);
			if (Number.isFinite(val) && val >= 0 && val <= 1) {
				return val;
			}
		}
	} catch {
		// localStorage might be unavailable
	}
	return INITIAL_VOLUME;
}

export interface PlayerControlsOptions {
	getAudio: () => HTMLAudioElement | null;
	currentTime: Ref<number>;
	duration: Ref<number>;
	onPositionMetadataUpdate: (payload: {
		duration: number;
		playbackRate: number;
		position: number;
	}) => void;
	onSeek: () => void;
}

export function createPlayerControls(options: PlayerControlsOptions) {
	const initialVolume = readInitialVolume();
	const volume = ref(initialVolume);
	const lastNonZeroVolume = ref(initialVolume > 0 ? initialVolume : 0.5);
	const playbackRate = ref(1.0);
	const isMuted = computed(() => volume.value === 0);

	const setVolume = (v: number) => {
		const clamped = Math.max(
			0,
			Math.min(1, Number.isFinite(v) ? v : INITIAL_VOLUME),
		);
		if (clamped > 0) {
			lastNonZeroVolume.value = clamped;
		}
		volume.value = clamped;
		if (typeof localStorage !== "undefined") {
			try {
				localStorage.setItem("playerVolume", String(clamped));
			} catch (error) {
				reportError(error, "Failed to persist player volume preference:");
			}
		}
		const audio = options.getAudio();
		if (audio) {
			audio.volume = computeActualVolume(clamped);
		}
	};

	const toggleMute = () => {
		if (volume.value > 0) {
			lastNonZeroVolume.value = volume.value;
			setVolume(0);
		} else {
			setVolume(lastNonZeroVolume.value > 0 ? lastNonZeroVolume.value : 0.5);
		}
	};

	const setPlaybackRate = (rate: number) => {
		const safeRate = Math.max(
			0.5,
			Math.min(3.0, Number.isFinite(rate) ? rate : 1.0),
		);
		playbackRate.value = safeRate;
		const audio = options.getAudio();
		if (audio) {
			audio.playbackRate = safeRate;
		}
		if (options.duration.value > 0) {
			options.onPositionMetadataUpdate({
				duration: options.duration.value,
				playbackRate: safeRate,
				position: options.currentTime.value,
			});
		}
	};

	const seek = (time: number) => {
		const safeTime = Math.max(0, Number.isFinite(time) ? time : 0);
		options.currentTime.value = safeTime;
		const audio = options.getAudio();
		if (audio && Math.abs(audio.currentTime - safeTime) > 0.03) {
			try {
				audio.currentTime = safeTime;
			} catch {
				// Metadata may not be available yet
			}
		}
		options.onSeek();
	};

	const skip = (seconds: number) => {
		const audio = options.getAudio();
		const current =
			audio && audio.currentTime > 0 ? audio.currentTime : options.currentTime.value;
		const audioDuration =
			Number.isFinite(audio?.duration) && (audio?.duration || 0) > 0
				? audio!.duration
				: options.duration.value;
		const targetTime = current + seconds;
		const newTime =
			audioDuration > 0 ? Math.min(targetTime, audioDuration) : targetTime;
		seek(Math.max(0, newTime));
	};

	return {
		volume,
		lastNonZeroVolume,
		isMuted,
		playbackRate,
		setVolume,
		toggleMute,
		setPlaybackRate,
		seek,
		skip,
	};
}
