import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
// @ts-expect-error Vitest resolves Vue SFCs through Vite; this test is outside the Vue TS project.
import TrackPopularityBars from "../../../../src/components/music/TrackPopularityBars.vue";
import {
	computeTrackHeatLevel,
	formatTrackPlayCountLabel,
	getMaxAlbumPlayCount,
	normalizePlayCount,
} from "../../../../src/utils/musicPopularity";

describe("musicPopularity utilities & TrackPopularityBars.vue", () => {
	it("normalizes counts and derives album max play count safely", () => {
		expect(normalizePlayCount(undefined)).toBe(0);
		expect(normalizePlayCount(-4)).toBe(0);
		expect(normalizePlayCount("12.9")).toBe(12);
		expect(
			getMaxAlbumPlayCount([
				{ play_count: 5 },
				{ play_count: 140 },
				{ play_count: null },
			]),
		).toBe(140);
		expect(getMaxAlbumPlayCount([])).toBe(0);
	});

	it("maps play_count to 0..5 heat levels with low-volume floor protection", () => {
		expect(computeTrackHeatLevel(0, 100)).toBe(0);
		// Single play in a brand-new album (max = 1) should not spike to 5/5.
		expect(computeTrackHeatLevel(1, 1)).toBe(1);
		expect(computeTrackHeatLevel(5, 20)).toBe(3);
		expect(computeTrackHeatLevel(20, 20)).toBe(5);
		expect(computeTrackHeatLevel(100, 1000)).toBe(2);
		expect(computeTrackHeatLevel(400, 1000)).toBe(3);
		expect(computeTrackHeatLevel(1000, 1000)).toBe(5);
	});

	it("formats tooltip/aria label consistently", () => {
		expect(formatTrackPlayCountLabel(0)).toBe("播放 0 次");
		expect(formatTrackPlayCountLabel(1280)).toBe("播放 1,280 次");
	});

	it("renders 5 bars with lit count matching heatLevel", () => {
		const wrapper = mount(TrackPopularityBars, {
			props: {
				playCount: 250,
				maxPlayCount: 500,
			},
		});

		expect(wrapper.attributes("role")).toBe("img");
		expect(wrapper.attributes("aria-label")).toBe("播放 250 次");
		expect(wrapper.attributes("title")).toBe("播放 250 次");
		expect(wrapper.attributes("data-heat-level")).toBe("4");

		const bars = wrapper.findAll(".track-popularity-bars__bar");
		expect(bars).toHaveLength(5);
		expect(bars.filter((bar) => bar.classes().includes("is-active"))).toHaveLength(4);
	});
});
