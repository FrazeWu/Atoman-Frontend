import type { RouteRecordRaw, Router } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import { useOnboardingStore } from "@/stores/onboarding";
import { useSiteAccessStore } from "@/stores/siteAccess";
import { resolveSiteContext } from "@/router/siteContext";

const isAdminRole = (role?: string) => role === "admin" || role === "owner";
const isModeratorRole = (role?: string) => role === "moderator" || isAdminRole(role);
const isOwnerRole = (role?: string) => role === "owner";

const disabledTarget = { path: "/__disabled__" };
const studioFeatureGates = {
	blog: { module: "blog", feature: "post.create" },
	podcast: { module: "podcast", feature: "podcast.publish" },
	video: { module: "video", feature: "video.publish" },
} as const;
const publicSystemPaths = new Set([
	"/login",
	"/register",
	"/forgot-password",
	"/auth/oauth/callback",
	"/auth/oauth/verify-email",
	"/auth/oauth/complete-profile",
	"/auth/oauth/confirm-account",
	"/auth/oauth/set-password",
	"/about",
	"/terms",
	"/privacy",
	"/guidelines",
	"/moderation-log",
	"/__not_found__",
	disabledTarget.path,
]);
const guestOnlyPaths = new Set(["/login", "/register", "/forgot-password"]);
let studioRoutesPromise: Promise<RouteRecordRaw[]> | null = null;

const isStudioPath = (path: string) => path === "/studio" || path.startsWith("/studio/");

async function ensureStudioRoutes(router: Router, skipDashboard = false) {
	if (router.hasRoute("studio-content")) return;
	studioRoutesPromise ??= import("@/router/routes/studio").then(({ studioRoutes }) => studioRoutes);
	for (const route of await studioRoutesPromise) {
		if (skipDashboard && route.path === "/studio" && Array.isArray(route.children)) {
			router.addRoute({
				...route,
				children: route.children.filter((child) => child.path !== ""),
			});
		} else {
			router.addRoute(route);
		}
	}
}

function resolveGuestRedirect(value: unknown) {
	if (typeof value !== "string") return "/feed";
	if (!value.startsWith("/") || value.startsWith("//")) return "/feed";
	if (value.includes("\\")) return "/feed";
	if (/[^\x20-\x7E]/.test(value)) return "/feed";
	const pathname = value.split(/[?#]/, 1)[0];
	return guestOnlyPaths.has(pathname) ? "/feed" : value;
}

export function installRouteGuards(router: Router) {
	router.beforeEach(async (to, _from) => {
		const hasMobileStudioRoot = router
			.getRoutes()
			.some((record) => record.path === "/studio" && record.meta?.mobileStudioRoot);
		if (isStudioPath(to.path) && !router.hasRoute("studio-content")) {
			if (!(hasMobileStudioRoot && to.path === "/studio")) {
				await ensureStudioRoutes(router, hasMobileStudioRoot);
				return to.fullPath;
			}
		}

		const authStore = useAuthStore();
		const onboardingStore = useOnboardingStore();
		const siteAccessStore = useSiteAccessStore();
		const isSettingRoute =
			to.path === "/site/setting" || to.path.startsWith("/site/setting/");
		const isPublicSystemRoute =
			publicSystemPaths.has(to.path) || to.path.startsWith("/guidelines/");
		const isGuestOnlyRoute = Boolean(to.meta.guestOnly);
		const requiresMusicEditorAuth =
			to.path === "/music" &&
			(to.query.editor === "artist-create" || to.query.editor === "album-edit");
		const requiresAuth = Boolean(to.meta.requiresAuth) || requiresMusicEditorAuth;
		const isPortalHome = to.meta.portalHome === true;
		const needsRestore =
			!authStore.validateSession() &&
			(requiresAuth || isGuestOnlyRoute || isPortalHome || to.meta.restoreSession === true);
		const needsSiteAccess =
			!isPortalHome &&
			!isSettingRoute &&
			!isPublicSystemRoute &&
			!siteAccessStore.loaded;
		const [restoredSession] = await Promise.all([
			needsRestore ? authStore.restoreSession() : Promise.resolve(authStore.validateSession()),
			needsSiteAccess
				? siteAccessStore.load().catch(() => {
					// Fail open with the default access config so a transient settings API
					// failure does not make the whole site unreachable.
				})
				: Promise.resolve(),
		]);
		const hasValidSession = restoredSession;

		if (hasValidSession) {
			onboardingStore.initialize(authStore.user);
		} else {
			onboardingStore.reset();
		}

		if (isPortalHome && hasValidSession) {
			return "/feed";
		}

		if (requiresAuth && !hasValidSession) {
			return { path: "/login", query: { redirect: to.fullPath } };
		}

		if (isGuestOnlyRoute && hasValidSession) {
			return resolveGuestRedirect(to.query.redirect);
		}

		if (to.meta.requiresModerator && !isModeratorRole(authStore.user?.role)) {
			return "/";
		}
		if (to.meta.requiresAdmin && !isAdminRole(authStore.user?.role)) {
			return "/";
		}
		if (to.meta.requiresOwner && !isOwnerRole(authStore.user?.role)) {
			return "/site/setting";
		}

		if (!isSettingRoute && !isPublicSystemRoute) {
			const targetUrl = new URL(to.fullPath, window.location.origin);
			const context = resolveSiteContext(
				window.location.hostname,
				targetUrl.search,
				to.path,
			);
			if (
				context.type === "module" &&
				!siteAccessStore.isModuleVisible(context.module)
			) {
				return disabledTarget;
			}
		}

		const configuredFeatureGate = to.meta.featureGate as
			| {
					module: Parameters<typeof siteAccessStore.isFeatureEnabled>[0];
					feature: Parameters<typeof siteAccessStore.isFeatureEnabled>[1];
			  }
			| undefined;
		const studioModule = String(to.params.module);
		const studioFeatureGate =
			to.meta.studioOverlay && studioModule in studioFeatureGates
				? studioFeatureGates[studioModule as keyof typeof studioFeatureGates]
				: undefined;
		const featureGate = configuredFeatureGate ?? studioFeatureGate;
		if (
			!isSettingRoute &&
			!isPublicSystemRoute &&
			featureGate &&
			!siteAccessStore.isFeatureEnabled(featureGate.module, featureGate.feature)
		) {
			return disabledTarget;
		}
	});
}
