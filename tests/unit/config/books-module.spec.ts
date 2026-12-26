import { describe, expect, it } from "vitest";
import {
  moduleNavOrder,
  moduleRooms,
  topbarNavOrder,
} from "@/config/moduleRooms";
import { moduleFeatureRoutes } from "@/router/routes/modules";
import { buildAppRoutes } from "@/router/buildAppRoutes";
import { mergeSiteAccess, siteAccessFeatures } from "@/config/siteAccess";
import { getMobileMoreItems, getMobilePrimaryTabs } from "@/composables/useResponsiveShell";
import { mobileAdditionalRoutes } from "../../../apps/mobile/mobileAdditionalRoutes";

describe("books module foundation", () => {
  it("exposes a compact books room in shared navigation config", () => {
    expect(moduleRooms.books).toMatchObject({
      name: "书籍",
      helper: "书目与阅读",
      publicPathSegment: "books",
      homePath: "/",
    });
    expect(moduleNavOrder).toContain("books");
    expect(topbarNavOrder).toEqual(["feed", "blog", "music", "video", "podcast", "books", "movies", "timelines", "papers", "oracle"]);
  });

  it("keeps the books feature definitions and enables the module by default", () => {
    const access = mergeSiteAccess(null);

    expect(siteAccessFeatures.books).toEqual([]);
    expect(access.modules.books.enabled).toBe(true);
    expect(access.modules.books.features).toEqual({});

    const customized = mergeSiteAccess({
      modules: {
        books: {
          enabled: true,
          features: { "books.submit": false },
        },
      },
    });
    expect(customized.modules.books.features["books.submit"]).toBe(false);
  });

  it("keeps books enabled by default while retaining its routes and navigation", () => {
    const access = mergeSiteAccess(null);

    expect(access.modules.books.enabled).toBe(true);
    expect(buildAppRoutes().some((route) => route.path === "/books")).toBe(true);
    expect(getMobilePrimaryTabs("books").length).toBeGreaterThan(0);
    expect(getMobileMoreItems().some((item) => item.module === "books")).toBe(true);
  });

  it("registers public and authenticated book route groups with feature gates", () => {
    const root = moduleFeatureRoutes.books.find((route) => route.path === "/");
    expect(root).toBeDefined();
    const children = root?.children ?? [];
    expect(children.map((route) => route.path)).toEqual([
      "",
      "search",
      "new",
      "work/:workId",
      "work/:workId/notes",
      "work/:workId/collections",
      "work/:workId/collections/:collectionId",
      "note-shares/:shareKey",
      "shared-notes",
      "edition/:editionId",
      "author/:personId",
      "tags",
      "shelf",
      "library",
      "lists",
      "lists/new",
      "lists/:listId/edit",
      "lists/:listId",
      "notes",
      "read",
      "read/:workId/:assetId/:revisionId",
      "read/:assetId",
      "public-read/:assetId",
    ]);
    expect(
      children.find((route) => route.path === "library")?.meta?.requiresAuth,
    ).toBe(true);
    expect(children.some(route => ['authors', 'contributions', 'review'].includes(route.path))).toBe(false);
    expect(children.find(route => route.path === 'read/:assetId')?.meta?.requiresAuth).toBe(true);
    expect(children.find(route => route.path === 'public-read/:assetId')?.meta?.requiresAuth).toBeUndefined();
  });

  it("keeps discovery mounted under route-driven detail sheets", () => {
    const children = moduleFeatureRoutes.books[0].children ?? [];
    const home = children.find(route => route.path === "")?.component;
    for (const path of ["new", "work/:workId", "edition/:editionId"]) {
      const detail = children.find(route => route.path === path);
      expect(detail?.components?.default).toBe(home);
      expect(detail?.components?.overlay).toBeDefined();
      expect(detail?.meta?.bookCatalog).toBe(true);
    }
    expect(children.find(route => route.path === 'new')?.meta?.requiresAuth).toBe(true);
  });

  it("shares booklist routes across desktop and mobile web with authenticated editing", () => {
    const desktop = moduleFeatureRoutes.books[0].children ?? [];
    const mobile = mobileAdditionalRoutes.find(route => route.path === '/books')?.children ?? [];
    for (const routes of [desktop, mobile]) {
      for (const path of ['lists/new', 'lists/:listId/edit']) {
        expect(routes.find(route => route.path === path)?.meta?.requiresAuth).toBe(true);
      }
      expect(routes.find(route => route.path === 'lists/:listId')?.meta?.requiresAuth).toBeUndefined();
      expect(String(routes.find(route => route.path === 'lists')?.component)).toContain('BookListsView.vue');
    }
  });
});
