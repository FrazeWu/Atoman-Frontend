import { getCurrentScope, onScopeDispose, watch } from 'vue'
import type { Router } from 'vue-router'

import { useMusicDrawers } from '@/composables/useMusicDrawers'
import { isStandaloneMobileApp } from '@/utils/appRuntime'

interface RouteSyncRegistration {
  stop: () => void
}

const registrations = new WeakMap<Router, RouteSyncRegistration>()
const musicEntityRoutePattern = /^\/music\/(?:artist|album|song|playlist)\/[^/]+$/

const retainedRoute = (layers: readonly { route?: string }[]) =>
  [...layers].reverse().find(layer => layer.route)?.route ?? '/music'

function matchesLayerRoute(layerRoute: string | undefined, fullPath: string, path: string): boolean {
  if (!layerRoute) return false
  if (layerRoute === fullPath) return true
  return !layerRoute.includes('?') && layerRoute === path
}

export function useMusicSheetRouteSync(router: Router) {
  const drawers = useMusicDrawers()

  if (!registrations.has(router)) {
    const stopLayersWatch = watch(drawers.layers, async (layers, previousLayers) => {
      const top = layers.at(-1)
      const currentPath = router.currentRoute.value.fullPath
      const currentRoutePath = router.currentRoute.value.path

      if (layers.length < previousLayers.length) {
        const removedLayers = previousLayers
          .slice(layers.length)
        const removedRouteLayers = removedLayers.filter(layer => layer.route)
        const currentRouteWasRemoved = removedRouteLayers
          .some(layer => matchesLayerRoute(layer.route, currentPath, currentRoutePath))

        if (currentRouteWasRemoved && removedRouteLayers.length > 0) {
          const back = window.history.state?.back
          if (isStandaloneMobileApp() && layers.length === 0 && typeof back === 'string' && !musicEntityRoutePattern.test(back.split('?')[0] || '')) {
            router.back()
            return
          }
          // Closing a sheet must not depend on the browser history shape. A
          // direct route visit, refresh, or interrupted navigation may not have
          // a matching history entry to go back to.
          await router.replace(retainedRoute(layers))
          return
        }
      }

      if (top?.route && !matchesLayerRoute(top.route, currentPath, currentRoutePath)) {
        // Navigation arrows replace the payload while retaining the sheet key.
        // Replacing the current history entry prevents closing the sheet from
        // navigating back into the entity that was replaced.
        const previousTop = previousLayers.at(-1)
        const isNewLayer = previousTop?.key !== top.key
        const navigate = isNewLayer ? router.push : router.replace
        await navigate(top.route)
        if (!drawers.layers.value.some(layer => layer.key === top.key)) {
          await router.replace(retainedRoute(drawers.layers.value))
          return
        }
      }
    })

    const stopRouteWatch = watch(() => router.currentRoute.value.fullPath, (fullPath) => {
      const path = router.currentRoute.value.path
      const matchingLayer = drawers.layers.value.find(layer => matchesLayerRoute(layer.route, fullPath, path))
      if (matchingLayer) {
        drawers.popToLayer(matchingLayer.key)
        return
      }

      // Entity route views create the new layer after navigation. Keep the
      // existing path mounted until that watcher has a chance to push it.
      if (musicEntityRoutePattern.test(path)) return

      if (drawers.layers.value.some(layer => layer.route)) {
        drawers.closeAll()
      }
    })

    const registration: RouteSyncRegistration = {
      stop: () => {
        stopLayersWatch()
        stopRouteWatch()
      },
    }
    registrations.set(router, registration)

    if (getCurrentScope()) {
      onScopeDispose(() => {
        if (registrations.get(router) !== registration) return
        registration.stop()
        registrations.delete(router)
      })
    }
  }

  if (!musicEntityRoutePattern.test(router.currentRoute.value.path) && drawers.layers.value.some(layer => layer.route)) {
    drawers.closeAll()
  }

  function syncEntityRoute(key: string, open: () => void) {
    if (drawers.layers.value.some(layer => layer.key === key)) {
      drawers.popToLayer(key)
    } else if (drawers.layers.value.some(layer => matchesLayerRoute(layer.route, router.currentRoute.value.fullPath, router.currentRoute.value.path))) {
      // Current-sheet navigation updates the layer route while preserving its key.
      // The route view must reuse that layer instead of opening a duplicate one.
      return
    } else {
      open()
    }
  }

  return { syncEntityRoute }
}
