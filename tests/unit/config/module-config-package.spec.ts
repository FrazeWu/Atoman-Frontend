import { describe, expect, it } from "vitest";
import {
	moduleNavOrder,
	moduleRooms,
	topbarNavOrder,
} from "../../../packages/module-config/src/index";

describe("@atoman/module-config", () => {
	it("keeps module identity and navigation order in a UI-independent package", () => {
		expect(moduleRooms.feed.publicPathSegment).toBe("feed");
		expect(moduleRooms.blog.publicPathSegment).toBe("posts");
		expect(moduleRooms.books.publicPathSegment).toBe("books");
		expect(moduleRooms.movies.publicPathSegment).toBe("movies");
		expect(moduleNavOrder).toEqual([
			"feed",
			"blog",
			"books",
			"movies",
			"music",
			"forum",
			"debate",
			"timeline",
			"timelines",
			"podcast",
			"video",
			"papers",
            "oracle",
		]);
		expect(topbarNavOrder).toEqual([
			"feed",
			"blog",
			"music",
			"video",
			"podcast",
			"books",
			"movies",
			"timelines",
			"papers",
            "oracle",
		]);
	});
});
