import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const playerControlsSource = readFileSync(
	resolve(__dirname, "../../../src/components/video/VideoPlayerControls.vue"),
	"utf8",
);

describe("VideoPlayerControls", () => {
	it("renders volume icon and progress timeline properly", () => {
		expect(playerControlsSource).toContain('class="vpc-timeline"');
		expect(playerControlsSource).toContain('class="vpc-progress"');
		expect(playerControlsSource).toContain('class="vpc-scrubber-handle"');
		expect(playerControlsSource).toContain('class="vpc-volume-wrap"');
	});

	it("keeps speed and volume popovers connected to their trigger hover areas", () => {
		expect(playerControlsSource).toContain("bottom: 100%;");
		expect(playerControlsSource).not.toContain("bottom: calc(100% + 0.5rem);");
	});
	it("exposes adaptive quality switcher when levels are provided while keeping unavailable settings disabled", () => {
		expect(playerControlsSource).toContain('data-control="quality"')
		expect(playerControlsSource).toContain('qualityLevels?: VideoQualityOption[]')
		expect(playerControlsSource).toContain("emit('selectQuality', option.index)")
		expect(playerControlsSource).toContain('画质切换暂不可用')
		expect(playerControlsSource).toContain('subtitlesAvailable?: boolean')
		expect(playerControlsSource).toContain("function toggleSubtitles()")
		expect(playerControlsSource).toContain("显示字幕")
		expect(playerControlsSource).toContain('播放器设置暂不可用')
		expect(playerControlsSource).not.toContain('1080P 高清')
	});

	it("synchronizes from media events instead of a polling timer", () => {
		expect(playerControlsSource).toContain("subscribeToMediaElement(video, syncState)")
		expect(playerControlsSource).toContain("removeVideoListeners?.()")
		expect(playerControlsSource).not.toContain("setInterval(syncState, 250)")
	});
});
