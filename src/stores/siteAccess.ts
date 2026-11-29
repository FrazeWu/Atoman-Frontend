import { apiRequestResult } from '@/api/client'
import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  getFeedFullTextMode,
  isForumCategoryRequestEnabled,
  mergeSiteAccess,
  type ModuleFeatureKey,
  type SiteAccess,
  type SiteAccessInput,
} from '@/config/siteAccess'
import { useApiUrl } from '@/composables/useApiUrl'
import type { ModuleRoomKey } from '@/config/moduleRooms'

export const useSiteAccessStore = defineStore('siteAccess', () => {
  const access = ref<SiteAccess>(mergeSiteAccess(null))
  const loaded = ref(false)
  const loading = ref(false)
  let pendingLoad: Promise<void> | null = null

  async function load(force = false) {
    if (!force && loaded.value) return
    if (pendingLoad) return pendingLoad

    pendingLoad = (async () => {
      loading.value = true
      const apiUrl = useApiUrl()
      const response = await apiRequestResult(`${apiUrl}/site/access`)
      if (!response.ok) {
        throw new Error(`站点访问配置加载失败 (${response.status})`)
      }
      access.value = mergeSiteAccess(response.data)
      loaded.value = true
    })().finally(() => {
      loading.value = false
      pendingLoad = null
    })

    return pendingLoad
  }

  async function save(nextAccess: SiteAccessInput, token: string | null) {
    const apiUrl = useApiUrl()
    const response = await apiRequestResult(`${apiUrl}/settings/site-access`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(nextAccess),
    })

    if (!response.ok) {
      throw new Error(response.data?.error || '保存失败')
    }

    access.value = mergeSiteAccess(response.data)
  }

  function isModuleVisible(module: ModuleRoomKey) {
    return access.value.modules[module]?.enabled ?? true
  }

  function isFeatureEnabled(module: ModuleRoomKey, feature: ModuleFeatureKey) {
    if (!isModuleVisible(module)) return false
    return access.value.modules[module]?.features?.[feature] ?? true
  }

  const visibleModuleKeys = computed(() => (
    Object.keys(access.value.modules).filter((key) => isModuleVisible(key as ModuleRoomKey)) as ModuleRoomKey[]
  ))

  const feedFullTextMode = computed(() => getFeedFullTextMode(access.value))
  const forumCategoryRequestEnabled = computed(() => isForumCategoryRequestEnabled(access.value))

  return {
    access,
    loaded,
    loading,
    visibleModuleKeys,
    feedFullTextMode,
    forumCategoryRequestEnabled,
    load,
    save,
    isModuleVisible,
    isFeatureEnabled,
  }
})
