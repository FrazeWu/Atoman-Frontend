// pi-lens-ignore: typescript:2307
import type { RouteRecordRaw } from "vue-router";
import PortalView from "@/views/portal/PortalView.vue";

export const MOBILE_MODULES = ["feed", "blog", "music", "books", "movies", "podcast", "video", "forum", "debate", "timeline", "papers", "oracle"] as const;

export const mobileInitialRoutes: RouteRecordRaw[] = [
	{
		path: "/",
		component: PortalView,
		meta: { portalHome: true },
	},
  { path: '/search', component: () => import('@/views/search/SearchResultsView.vue'), meta: { restoreSession: true } },
	{
		path: "/login",
		component: () => import("@/views/auth/LoginView.vue"),
		meta: { authLayout: true, guestOnly: true },
	},
	{
		path: "/register",
		component: () => import("@/views/auth/LoginView.vue"),
		meta: { authLayout: true, guestOnly: true },
	},
	{
		path: "/forgot-password",
		component: () => import("@/views/auth/ForgotPasswordView.vue"),
		meta: { authLayout: true, guestOnly: true },
	},
	{
		path: "/__disabled__",
		component: () => import("@/views/system/ModuleUnavailableView.vue"),
	},
	{
		path: "/:pathMatch(.*)*",
		component: () => import("@/views/system/NotFoundView.vue"),
	},
];
