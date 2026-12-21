import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import TrackNowPlayingMark from "@/components/music/TrackNowPlayingMark.vue";

describe("TrackNowPlayingMark.vue", () => {
	it("renders three animated equalizer bars while playing", () => {
		const wrapper = mount(TrackNowPlayingMark, {
			props: { playing: true },
		});

		expect(wrapper.classes()).toContain("is-playing");
		expect(wrapper.classes()).not.toContain("is-paused");
		expect(wrapper.attributes("aria-hidden")).toBe("true");
		expect(wrapper.findAll(".track-now-playing-bar")).toHaveLength(3);
	});

	it("renders static paused bars when the track is current but paused", () => {
		const wrapper = mount(TrackNowPlayingMark, {
			props: { playing: false },
		});

		expect(wrapper.classes()).toContain("is-paused");
		expect(wrapper.classes()).not.toContain("is-playing");
		expect(wrapper.findAll(".track-now-playing-bar")).toHaveLength(3);
	});
});
