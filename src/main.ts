import { createApp, type Component } from "vue";
import { createPinia } from "pinia";
import type { Router } from "vue-router";
import { VueQueryPlugin } from "@tanstack/vue-query";
import { createQueryClient } from "@/app/providers/queryClient";
import "./style.css";
import { installProductionErrorReporting } from "./utils/clientErrorReport";
import { reportError } from "./utils/logger";
import { waitForInitialPaint } from "./utils/waitForInitialPaint";
import {
  installStaleViteChunkRecovery,
  recoverStaleViteChunk,
} from "./utils/staleViteChunkRecovery";

const isMobileRuntime = () => {
  const mobileUserAgent = /Android|iPhone|iPad|iPod|Mobile/i.test(
    navigator.userAgent,
  );
  return (
    mobileUserAgent ||
    window.matchMedia?.("(max-width: 767px)").matches === true
  );
};

const mobileRuntime = isMobileRuntime();

installProductionErrorReporting();
installStaleViteChunkRecovery();
document.documentElement.dataset.atomanApp = mobileRuntime
  ? "mobile"
  : "desktop";

window.addEventListener("error", (event) => {
  const error = event.error || event.message;
  if (recoverStaleViteChunk(error)) return;
  reportError(error, "未处理运行时错误");
});
window.addEventListener("unhandledrejection", (event) => {
  if (recoverStaleViteChunk(event.reason)) return;
  reportError(event.reason, "未处理 Promise 异常");
});

const clearBootShell = (immediate = false) => {
  const remove = () => {
    const timer = (window as Window & { __atomanBootShellTimer?: number }).__atomanBootShellTimer;
    if (typeof timer === "number") {
      window.clearTimeout(timer);
      delete (window as Window & { __atomanBootShellTimer?: number }).__atomanBootShellTimer;
    }
    delete document.documentElement.dataset.bootShell;
  };
  if (immediate || typeof document === "undefined") {
    remove();
    return;
  }
  const pendingStyles = Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel="preload"][as="style"]'),
  );
  if (!pendingStyles.length) {
    remove();
    return;
  }
  let remaining = pendingStyles.length;
  const done = () => {
    remaining -= 1;
    if (remaining <= 0) remove();
  };
  for (const link of pendingStyles) {
    link.addEventListener("load", done, { once: true });
    link.addEventListener("error", done, { once: true });
  }
  window.setTimeout(remove, 800);
};

const bootstrap = async () => {
  await waitForInitialPaint();

  let rootComponent: Component;
  let appRouter: Router;

  if (mobileRuntime) {
    const [appModule, routerModule] = await Promise.all([
      import("../apps/mobile/MobileApp.vue"),
      import("../apps/mobile/router"),
    ]);
    rootComponent = appModule.default;
    appRouter = routerModule.default;
  } else {
    const [appModule, routerModule] = await Promise.all([
      import("./App.vue"),
      import("./router"),
    ]);
    rootComponent = appModule.default;
    appRouter = routerModule.default;
  }

  const app = createApp(rootComponent);
  app.config.errorHandler = (error, _instance, info) => {
    reportError(error, `${mobileRuntime ? "Vue mobile" : "Vue"}: ${info}`);
  };
  appRouter.onError((error) => {
    if (recoverStaleViteChunk(error)) return;
    reportError(error, `${mobileRuntime ? "移动端" : ""}路由加载失败`);
  });

  const queryClient = createQueryClient();
  app.use(VueQueryPlugin, { queryClient });
  app.use(createPinia());
  app.use(appRouter);
  app.mount("#app");
  clearBootShell();
};

void bootstrap().catch((error) => {
  clearBootShell(true);
  reportError(error, "应用启动失败");
});
