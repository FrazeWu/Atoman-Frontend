<template>
  <div class="tl-map-workspace">
    <!-- Main Full-bleed 3D Globe Stage -->
    <div class="tl-map-stage">
      <!-- 1. Top-Left HUD: Coordinate / Place Search + Globe Pin Annotation -->
      <div class="tl-locate-bar" :class="{ 'is-drawer-open': drawerOpen }" data-testid="map-locate-bar">
        <div class="tl-locate-bar__main">
          <input
            v-model="locateInput"
            type="text"
            class="tl-locate-bar__input"
            data-testid="map-locate-input"
            placeholder="输入经纬度或古今地名…"
            @focus="locateDropdownOpen = true"
            @input="onLocateInputChange"
            @keydown.enter.prevent="submitLocateBar"
          />
          <button
            v-if="locateInput"
            type="button"
            class="tl-locate-bar__clear"
            aria-label="清空定位输入"
            @click="clearLocateBar"
          >
            ✕
          </button>
          <PButton
            size="sm"
            data-testid="map-locate-submit"
            @click="submitLocateBar"
          >
            飞跃定位
          </PButton>
          <PButton
            size="sm"
            :variant="interactionMode === 'pick-point' ? 'primary' : 'secondary'"
            data-testid="map-pick-annotate-btn"
            @click="togglePickAnnotateMode"
          >
            {{ interactionMode === 'pick-point' ? '取消选点' : '落针标注' }}
          </PButton>
        </div>

        <!-- Coordinate / Place Search Dropdown -->
        <div
          v-if="locateDropdownOpen && (parsedLocateCoord || geocodeLoading || geocodeCandidates.length || locateHintError)"
          class="tl-locate-dropdown"
          data-testid="map-locate-dropdown"
        >
          <button
            v-if="parsedLocateCoord"
            type="button"
            class="tl-locate-item tl-locate-item--coord"
            data-testid="map-locate-coord-option"
            @click="confirmCoordinateLocate(parsedLocateCoord.lat, parsedLocateCoord.lng)"
          >
            <div class="tl-locate-item__top">
              <span class="tl-locate-badge tl-locate-badge--coord">经纬度直达</span>
              <strong>{{ formatLatLngCN(parsedLocateCoord.lat, parsedLocateCoord.lng, 5) }}</strong>
            </div>
            <div class="tl-locate-item__sub">
              {{ parsedLocateCoord.orderNote ? `${parsedLocateCoord.orderNote} · ` : '' }}点击飞跃至该地球坐标并打开时间标注面板
            </div>
          </button>

          <div v-if="geocodeLoading" class="tl-locate-status">正在检索古今地名与全球地理坐标…</div>
          <div v-else-if="locateHintError" class="tl-locate-status tl-locate-status--err">{{ locateHintError }}</div>

          <button
            v-for="(cand, idx) in geocodeCandidates"
            :key="`${cand.source_kind}-${cand.latitude}-${cand.longitude}-${idx}`"
            type="button"
            class="tl-locate-item"
            data-testid="map-locate-place-option"
            @click="selectGeocodeCandidate(cand)"
          >
            <div class="tl-locate-item__top">
              <span
                class="tl-locate-badge"
                :class="{ 'tl-locate-badge--ancient': cand.source_kind === 'gazetteer' }"
              >
                {{ cand.category_label }}
              </span>
              <strong>{{ cand.name }}</strong>
              <span v-if="cand.modern_name && cand.modern_name !== cand.name" class="tl-muted">
                今{{ cand.modern_name }}
              </span>
            </div>
            <div class="tl-locate-item__sub">
              <span v-if="cand.admin_path">{{ cand.admin_path }} · </span>
              <span>{{ formatLatLngCN(cand.latitude, cand.longitude, 4) }}</span>
            </div>
          </button>
        </div>

        <!-- Subtle Year Changes Chip under search bar when available -->
        <div v-if="snapshot?.year_changes?.length && !locateDropdownOpen" class="tl-map-changes-chip">
          <strong>当年变迁：</strong>
          <span>{{ snapshot.year_changes.slice(0, 2).join('；') }}</span>
        </div>
      </div>

      <!-- 2. Top-Right HUD: Quick Reading Tools + Collapsed "视图与图层" Popover -->
      <div class="tl-map-hud-tr">
        <div class="tl-map-hud-tr__btns">
          <PButton
            size="sm"
            variant="secondary"
            data-testid="map-tools-trigger"
            @click="openToolsSheet({ tab: 'era', year })"
          >
            读史工具
          </PButton>
          <PButton
            size="sm"
            :variant="showLayerPanel ? 'primary' : 'secondary'"
            data-testid="map-layers-popover-btn"
            @click="showLayerPanel = !showLayerPanel"
          >
            视图与图层
          </PButton>
        </div>

        <aside v-if="showLayerPanel" class="tl-map-dock" data-testid="map-layers-popover">
          <div class="tl-map-dock__section">
            <div class="tl-map-dock__title">地球形态与地表底图</div>
            <div class="tl-seg tl-seg--full" role="group" aria-label="地图形态切换">
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': projectionMode === 'globe' }"
                data-testid="map-proj-globe"
                @click="projectionMode = 'globe'"
              >
                三维地球
              </button>
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': projectionMode === 'mercator' }"
                data-testid="map-proj-mercator"
                @click="projectionMode = 'mercator'"
              >
                平面地图
              </button>
            </div>

            <div class="tl-seg tl-seg--full" role="group" aria-label="地表底图切换">
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': baseLayer === 'satellite' }"
                data-testid="map-base-satellite"
                @click="baseLayer = 'satellite'"
              >
                卫星地球
              </button>
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': baseLayer === 'relief' }"
                data-testid="map-base-relief"
                @click="baseLayer = 'relief'"
              >
                自然山川
              </button>
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': baseLayer === 'modern' }"
                data-testid="map-base-modern"
                @click="baseLayer = 'modern'"
              >
                现代街道
              </button>
            </div>
          </div>

          <div class="tl-map-dock__section">
            <div class="tl-map-dock__title">地图注记语言</div>
            <div class="tl-seg tl-seg--full" role="group" aria-label="地图注记语言切换">
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': mapLanguage === 'zh' }"
                data-testid="map-lang-zh"
                @click="setMapLanguage('zh')"
              >
                中文
              </button>
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': mapLanguage === 'en' }"
                data-testid="map-lang-en"
                @click="setMapLanguage('en')"
              >
                English
              </button>
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': mapLanguage === 'local' }"
                data-testid="map-lang-local"
                @click="setMapLanguage('local')"
              >
                当地原名
              </button>
            </div>
          </div>

          <div class="tl-map-dock__section">
            <div class="tl-map-dock__title">古今地名显示</div>
            <div class="tl-seg tl-seg--full" role="group" aria-label="古今地名显示">
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': placeLabelMode === 'ancient' }"
                @click="placeLabelMode = 'ancient'"
              >
                古地名
              </button>
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': placeLabelMode === 'dual' }"
                @click="placeLabelMode = 'dual'"
              >
                古今对照
              </button>
              <button
                type="button"
                class="tl-seg__btn"
                :class="{ 'is-active': placeLabelMode === 'modern' }"
                @click="placeLabelMode = 'modern'"
              >
                今地名
              </button>
            </div>
          </div>

          <div class="tl-map-dock__section">
            <div class="tl-map-dock__title">地球与历史图层</div>
            <label class="tl-check"><input v-model="layerToggles.terrain3d" type="checkbox" /> 三维山脉地形起伏</label>

            <div class="tl-layer-item">
              <label class="tl-check"><input v-model="layerToggles.referenceLabels" type="checkbox" /> 现代政区与城市参照</label>
              <div v-if="layerToggles.referenceLabels" class="tl-opacity-row">
                <span>透明度</span>
                <input
                  v-model.number="layerOpacities.referenceLabels"
                  type="range"
                  min="0.15"
                  max="1"
                  step="0.05"
                  aria-label="现代政区与城市参照透明度"
                  class="tl-opacity-slider"
                />
                <span class="tl-opacity-val">{{ Math.round(layerOpacities.referenceLabels * 100) }}%</span>
              </div>
            </div>

            <label class="tl-check"><input v-model="layerToggles.events" type="checkbox" /> 同期历史事件标点</label>
            <label class="tl-check"><input v-model="layerToggles.places" type="checkbox" /> 古今地名坐标标点</label>

            <div class="tl-layer-item">
              <label class="tl-check"><input v-model="layerToggles.waterways" type="checkbox" /> 先秦古水系与禹河故道</label>
              <div v-if="layerToggles.waterways" class="tl-opacity-row">
                <span>透明度</span>
                <input
                  v-model.number="layerOpacities.waterways"
                  type="range"
                  min="0.15"
                  max="1"
                  step="0.05"
                  aria-label="古水系透明度"
                  class="tl-opacity-slider"
                />
                <span class="tl-opacity-val">{{ Math.round(layerOpacities.waterways * 100) }}%</span>
              </div>
            </div>

            <div class="tl-layer-item">
              <label class="tl-check"><input v-model="layerToggles.territories" type="checkbox" /> 诸侯政权示意范围</label>
              <div v-if="layerToggles.territories" class="tl-opacity-row">
                <span>透明度</span>
                <input
                  v-model.number="layerOpacities.territories"
                  type="range"
                  min="0.1"
                  max="0.7"
                  step="0.05"
                  aria-label="政权范围透明度"
                  class="tl-opacity-slider"
                />
                <span class="tl-opacity-val">{{ Math.round(layerOpacities.territories * 100) }}%</span>
              </div>
            </div>

            <div class="tl-layer-item">
              <label class="tl-check">
                <input
                  v-model="layerToggles.historicalRoutes"
                  type="checkbox"
                  data-testid="layer-toggle-historical-routes"
                />
                历史丝路与运河专题层
              </label>
              <div v-if="layerToggles.historicalRoutes" class="tl-opacity-row">
                <span>透明度</span>
                <input
                  v-model.number="layerOpacities.historicalRoutes"
                  type="range"
                  min="0.2"
                  max="1"
                  step="0.05"
                  aria-label="历史路线透明度"
                  class="tl-opacity-slider"
                />
                <span class="tl-opacity-val">{{ Math.round(layerOpacities.historicalRoutes * 100) }}%</span>
              </div>
            </div>

            <div class="tl-layer-item">
              <label class="tl-check">
                <input
                  v-model="layerToggles.graticule"
                  type="checkbox"
                  data-testid="layer-toggle-graticule"
                />
                经纬网网格（15° 刻度）
              </label>
              <div v-if="layerToggles.graticule" class="tl-opacity-row">
                <span>透明度</span>
                <input
                  v-model.number="layerOpacities.graticule"
                  type="range"
                  min="0.1"
                  max="0.85"
                  step="0.05"
                  aria-label="经纬网透明度"
                  class="tl-opacity-slider"
                />
                <span class="tl-opacity-val">{{ Math.round(layerOpacities.graticule * 100) }}%</span>
              </div>
            </div>
          </div>

          <div class="tl-map-dock__section" data-testid="custom-overlay-section">
            <div class="tl-map-dock__title">自定义 GeoJSON / KML 叠加</div>
            <div class="tl-analysis-btns">
              <PButton
                size="sm"
                variant="secondary"
                data-testid="custom-overlay-upload-btn"
                @click="triggerCustomOverlayUpload"
              >
                导入文件
              </PButton>
              <PButton
                size="sm"
                variant="secondary"
                data-testid="custom-overlay-paste-btn"
                @click="openCustomOverlayModal"
              >
                粘贴数据
              </PButton>
            </div>
            <input
              ref="customOverlayFileInput"
              type="file"
              accept=".geojson,.json,.kml,application/geo+json,application/vnd.google-earth.kml+xml"
              class="tl-sr-only"
              @change="onCustomOverlayFileSelected"
            />
            <div v-if="customOverlays.length" class="tl-custom-list">
              <div
                v-for="item in customOverlays"
                :key="item.id"
                class="tl-custom-item"
                data-testid="custom-overlay-item"
              >
                <div class="tl-custom-item__head">
                  <label class="tl-check tl-custom-item__name">
                    <input v-model="item.visible" type="checkbox" />
                    <span class="tl-swatch" :style="{ background: item.color }" />
                    <span>{{ item.name }}</span>
                  </label>
                  <div class="tl-custom-item__actions">
                    <button
                      v-if="item.bounds || item.center"
                      type="button"
                      class="tl-custom-btn"
                      @click="focusCustomOverlay(item)"
                    >
                      定位
                    </button>
                    <button
                      type="button"
                      class="tl-custom-btn tl-custom-btn--danger"
                      @click="removeCustomOverlay(item.id)"
                    >
                      移除
                    </button>
                  </div>
                </div>
                <div class="tl-opacity-row">
                  <span>{{ item.featureCount }} 要素</span>
                  <input
                    v-model.number="item.opacity"
                    type="range"
                    min="0.15"
                    max="1"
                    step="0.05"
                    :aria-label="`${item.name} 透明度`"
                    class="tl-opacity-slider"
                  />
                  <span class="tl-opacity-val">{{ Math.round(item.opacity * 100) }}%</span>
                </div>
              </div>
            </div>
          </div>

          <div class="tl-map-dock__section">
            <div class="tl-map-dock__title">空间叠加分析</div>
            <div class="tl-analysis-btns">
              <PButton size="sm" variant="secondary" @click="runHeatmapAnalysis">事件分布热力</PButton>
              <PButton
                size="sm"
                variant="secondary"
                :disabled="!selectedTerritory"
                @click="runPolityAnalysis"
              >
                疆域内事件与人物
              </PButton>
              <PButton size="sm" variant="secondary" @click="startRegionDraw">框选区域纪年</PButton>
              <PButton size="sm" variant="secondary" @click="openEncountersDrawer">人物行迹交汇</PButton>
            </div>
            <div v-if="interactionMode === 'draw-region'" class="tl-dock-tip">
              请在地图上依次点击绘制封闭区域，双击完成自动统计。
              <button type="button" class="tl-text-btn" @click="interactionMode = 'browse'">取消绘制</button>
            </div>
          </div>

          <div class="tl-map-dock__section">
            <div class="tl-map-dock__title">叠加人物时间行迹</div>
            <div class="tl-person-chips">
              <button
                v-for="p in personOptions.slice(0, 12)"
                :key="p.id"
                type="button"
                class="tl-person-chip"
                :class="{ 'is-active': selectedPersonIds.includes(p.id) }"
                @click="togglePersonOverlay(p.id)"
              >
                {{ p.name }}
              </button>
            </div>
          </div>
        </aside>
      </div>

      <TimelineMapCanvas
        ref="mapCanvasRef"
        v-model:projection-mode="projectionMode"
        :base-layer="baseLayer"
        :map-language="mapLanguage"
        :enable-terrain="layerToggles.terrain3d"
        :show-reference-labels="layerToggles.referenceLabels"
        :place-label-mode="placeLabelMode"
        :interaction-mode="interactionMode"
        :show-territories="layerToggles.territories"
        :show-waterways="layerToggles.waterways"
        :show-historical-routes="layerToggles.historicalRoutes"
        :show-graticule="layerToggles.graticule"
        :show-places="layerToggles.places"
        :show-events="layerToggles.events"
        :show-heatmap="showHeatmap"
        :layer-opacities="layerOpacities"
        :custom-overlays="customOverlays"
        :territories="snapshot?.territories || []"
        :waterways="snapshot?.waterways || []"
        :places="snapshot?.places || []"
        :events="snapshot?.events || []"
        :trajectories="snapshot?.trajectories || []"
        :heatmap-points="heatmapData?.points || []"
        :selected-event-id="selectedEvent?.id || null"
        :selected-territory-id="selectedTerritory?.id || null"
        :editing-feature="selectedTerritory"
        :before-geo-json="diffPreview.before"
        :after-geo-json="diffPreview.after"
        :picked-coordinate="pickedCoord"
        :focus-target="focusTarget"
        @map-click="onEmptyMapClick"
        @pick-coordinate="onPickedCoordinate"
        @select-territory="onSelectTerritory"
        @select-event="onSelectEvent"
        @select-place="onSelectPlace"
        @region-drawn="onRegionDrawn"
        @boundary-changed="onBoundaryDraftChanged"
      />
    </div>

    <!-- 3. Bottom Unified Time Bar (Year / Era Badge + Scrubber Merged Together) -->
    <footer class="tl-map-hud-bottom" data-testid="map-unified-timebar">
      <div class="tl-map-hud__year-badge">
        <span class="tl-map-hud__year-main">{{ snapshot?.year_label || formatHistoricalYear(year) }}</span>
        <span v-if="snapshot?.ganzhi" class="tl-map-hud__year-sub">{{ snapshot.ganzhi }}年</span>
        <span v-if="snapshot?.regnal_notes?.length" class="tl-map-hud__regnal">
          · {{ snapshot.regnal_notes[0] }}
        </span>
      </div>

      <div class="tl-scrubber-controls">
        <PButton size="sm" variant="secondary" class="tl-scrubber-decade" @click="stepYear(-10)">-10年</PButton>
        <PButton size="sm" variant="secondary" @click="stepYear(-1)">-1年</PButton>
        <PButton size="sm" @click="togglePlay">{{ isPlaying ? '暂停' : '演进播放' }}</PButton>
        <PButton size="sm" variant="secondary" @click="stepYear(1)">+1年</PButton>
        <PButton size="sm" variant="secondary" class="tl-scrubber-decade" @click="stepYear(10)">+10年</PButton>
      </div>

      <input
        v-model.number="year"
        type="range"
        :min="sliderBounds.min"
        :max="sliderBounds.max"
        step="1"
        class="tl-scrubber-slider"
        aria-label="历史年份轴"
        @change="onSliderCommit"
      />

      <div class="tl-scrubber-window">
        <div class="tl-year-jump">
          <input
            v-model="yearJumpInput"
            type="number"
            class="tl-year-jump__input"
            placeholder="年份"
            aria-label="输入年份跳转（公元前为负）"
            @keydown.enter.prevent="applyYearJumpInput"
          />
          <PButton size="sm" variant="secondary" @click="applyYearJumpInput">跳转</PButton>
        </div>

        <div class="tl-seg" role="group" aria-label="事件时间窗">
          <button
            v-for="opt in windowYearOptions"
            :key="opt.value"
            type="button"
            class="tl-seg__btn"
            :class="{ 'is-active': windowYears === opt.value }"
            @click="setWindowYears(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>
    </footer>

    <!-- Side Partial PSheet (42rem, allows simultaneous 3D globe interaction) -->
    <PSheet
      :show="drawerOpen"
      mode="partial"
      partial-width="var(--a-comment-sheet-width)"
      close-type="header"
      allow-background-interaction
      :title="drawerTitle"
      @close="closeDrawer"
    >
      <div class="tl-map-drawer">
        <!-- Mode: Locate & Time/Place Annotation ("定位与时空标注") -->
        <template v-if="drawerMode === 'annotate' && pickedCoord">
          <TimelineGlobeAnnotatePane
            :coordinate="pickedCoord"
            :default-year="year"
            :is-authenticated="authStore.isAuthenticated"
            :person-options="personOptions"
            :reverse-info="reverseInfo"
            :reverse-loading="reverseLoading"
            :initial-place-hint="annotatePlaceHint"
            @update-coordinate="onManualCoordinateUpdate"
            @created-event="onCreatedEventAnnotation"
            @created-trajectory="onCreatedTrajectoryAnnotation"
            @created-place="onCreatedPlaceAnnotation"
            @cancel="closeDrawer"
          />
        </template>

        <!-- Mode: Point Place Trace ("点地溯源") -->
        <template v-else-if="drawerMode === 'trace'">
          <div v-if="drawerLoading" class="tl-drawer-state">正在溯源该坐标地理与历史沿革…</div>
          <template v-else-if="traceResult">
            <div class="tl-trace-head">
              <div>
                <div class="tl-trace-head__coord">
                  {{ formatLatLngCN(traceResult.latitude, traceResult.longitude, 4) }}
                </div>
                <div v-if="reverseInfo?.admin_path || reverseInfo?.modern_name" class="tl-muted">
                  现代位置：{{ reverseInfo.admin_path || reverseInfo.modern_name }}
                </div>
              </div>
              <PButton
                size="sm"
                data-testid="trace-to-annotate-btn"
                @click="openAnnotateAt(traceResult.latitude, traceResult.longitude)"
              >
                在此位置添加时间标注
              </PButton>
            </div>

            <section class="tl-drawer-sec">
              <h3>历代归属沿革</h3>
              <PEmpty
                v-if="!traceResult.polity_history.length"
                title="该坐标暂无政权版图记录"
                description="可直接点击右上角「在此位置添加时间标注」录入历史事件、人物行迹或古今地名。"
              />
              <div v-else class="tl-drawer-list">
                <div v-for="item in traceResult.polity_history" :key="item.feature_id" class="tl-drawer-card">
                  <div class="tl-drawer-card__head">
                    <span class="tl-swatch" :style="{ background: item.color_hex }" />
                    <strong>{{ item.name }}</strong>
                    <span class="tl-muted">
                      {{ formatHistoricalYear(item.valid_from_year) }} — {{ formatHistoricalYear(item.valid_to_year) }}
                    </span>
                  </div>
                  <p v-if="item.change_note" class="tl-drawer-card__desc">{{ item.change_note }}</p>
                </div>
              </div>
            </section>
            <section v-if="traceResult.nearby_places.length" class="tl-drawer-sec">
              <h3>周边古今地名</h3>
              <div class="tl-drawer-list">
                <div v-for="pl in traceResult.nearby_places" :key="pl.id" class="tl-drawer-card">
                  <strong>{{ pl.canonical_name }}</strong> · 今{{ pl.modern_name }}
                  <span v-if="pl.modern_admin_path" class="tl-muted">（{{ pl.modern_admin_path }}）</span>
                </div>
              </div>
            </section>
            <section v-if="traceResult.nearby_events.length" class="tl-drawer-sec">
              <h3>附近历史事件</h3>
              <div class="tl-drawer-list">
                <div v-for="ev in traceResult.nearby_events" :key="ev.id" class="tl-drawer-card">
                  <strong>{{ ev.title }}</strong>
                  <span class="tl-muted">{{ ev.date_display || formatHistoricalYear(ev.start_year || 0) }}</span>
                </div>
              </div>
            </section>
            <section v-if="traceResult.passing_persons.length" class="tl-drawer-sec">
              <h3>曾行经此地的历史人物</h3>
              <div class="tl-drawer-list">
                <RouterLink
                  v-for="ps in traceResult.passing_persons"
                  :key="`${ps.person_id}-${ps.year}`"
                  :to="`/timeline/person/${ps.person_id}`"
                  class="tl-drawer-card tl-drawer-card--link"
                >
                  <strong>{{ ps.name }}</strong> · {{ ps.place_name }}（{{ ps.date_label }}）
                </RouterLink>
              </div>
            </section>
          </template>
        </template>

        <!-- Mode: Territory Inspector & Boundary Editor -->
        <template v-else-if="drawerMode === 'territory' && selectedTerritory">
          <div class="tl-drawer-meta">
            <span>
              有效时段：{{ formatHistoricalYear(selectedTerritory.valid_from_year) }} —
              {{ formatHistoricalYear(selectedTerritory.valid_to_year) }}
            </span>
            <span v-if="selectedTerritory.modern_name"> · 今{{ selectedTerritory.modern_name }}</span>
          </div>
          <p v-if="selectedTerritory.change_note" class="tl-drawer-desc">{{ selectedTerritory.change_note }}</p>

          <div class="tl-drawer-actions">
            <PButton size="sm" variant="secondary" @click="runPolityAnalysis">疆域内事件与人物</PButton>
            <PButton
              v-if="authStore.isAuthenticated && interactionMode !== 'edit-boundary'"
              size="sm"
              data-testid="map-edit-boundary-btn"
              @click="startBoundaryEdit"
            >
              修订疆域边界
            </PButton>
            <PButton size="sm" variant="secondary" @click="openTerritoryHistory">查看修订历史</PButton>
          </div>

          <div v-if="interactionMode === 'edit-boundary'" class="tl-boundary-form">
            <div class="tl-boundary-form__tip">
              在左侧平面地图中拖动多边形节点以调整疆界，完成后填写生效时段、史料出处与修改原因即可保存。
            </div>
            <div class="tl-field">
              <label class="tl-field__label">生效方式</label>
              <PSelect
                :model-value="boundaryForm.effective_mode"
                :options="boundaryEffectiveOptions"
                @update:model-value="
                  (val) => (boundaryForm.effective_mode = String(val) as 'current' | 'split_from_year' | 'custom')
                "
              />
            </div>
            <div v-if="boundaryForm.effective_mode === 'custom'" class="tl-field-row">
              <PInput v-model="boundaryForm.valid_from_year" type="number" placeholder="起始年（前为负）" />
              <PInput v-model="boundaryForm.valid_to_year" type="number" placeholder="结束年（前为负）" />
            </div>
            <div class="tl-field">
              <label class="tl-field__label">变迁摘要（展示于地图顶部）</label>
              <PInput v-model="boundaryForm.change_note" placeholder="如：晋国迁都新田并拓晋北" />
            </div>
            <TimelineSourcesEditor v-model="boundaryForm.sources" required />
            <div class="tl-field">
              <label class="tl-field__label">修改原因 *</label>
              <PInput v-model="boundaryForm.change_summary" placeholder="请说明边界调整依据" />
            </div>
            <p v-if="boundaryError" class="tl-error">{{ boundaryError }}</p>
            <div class="tl-drawer-actions">
              <PButton variant="secondary" size="sm" @click="cancelBoundaryEdit">取消修订</PButton>
              <PButton size="sm" :disabled="boundarySaving" @click="saveBoundaryEdit">
                {{ boundarySaving ? '保存中…' : '保存疆域修订' }}
              </PButton>
            </div>
          </div>

          <div v-if="polityAnalysis" class="tl-drawer-sec">
            <h3>
              疆域内统计（{{ polityAnalysis.events_count }} 事件 · {{ polityAnalysis.places_count }} 城邑 ·
              {{ polityAnalysis.persons_count }} 人物）
            </h3>
            <div class="tl-drawer-list">
              <div v-for="ev in polityAnalysis.events.slice(0, 12)" :key="ev.id" class="tl-drawer-card">
                <strong>{{ ev.title }}</strong>
                <span class="tl-muted">{{ ev.date_display }}</span>
              </div>
            </div>
          </div>
        </template>

        <!-- Mode: Heatmap Analysis -->
        <template v-else-if="drawerMode === 'heatmap'">
          <div v-if="drawerLoading" class="tl-drawer-state">正在统计事件分布热力…</div>
          <template v-else-if="heatmapData">
            <div class="tl-drawer-meta">
              统计范围：{{ formatHistoricalYear(heatmapData.range_start) }} —
              {{ formatHistoricalYear(heatmapData.range_end) }}，共 {{ heatmapData.total_events }} 条定位事件。
            </div>
            <div class="tl-drawer-list">
              <div v-for="cat in heatmapData.category_breakdown" :key="cat.category" class="tl-drawer-card">
                <div class="tl-drawer-card__head">
                  <span class="tl-swatch" :style="{ background: cat.color }" />
                  <strong>{{ cat.label }}</strong>
                  <span class="tl-muted">{{ cat.count }} 条</span>
                </div>
              </div>
            </div>
          </template>
        </template>

        <!-- Mode: Region Analysis -->
        <template v-else-if="drawerMode === 'region'">
          <div v-if="drawerLoading" class="tl-drawer-state">正在生成区域纪年史…</div>
          <template v-else-if="regionAnalysis">
            <div class="tl-drawer-meta">
              框选区域内共检索到 {{ regionAnalysis.events_count }} 条事件、{{ regionAnalysis.places_count }} 处古今地名。
            </div>
            <div class="tl-drawer-list">
              <div v-for="ev in regionAnalysis.events" :key="ev.id" class="tl-drawer-card">
                <strong>{{ ev.title }}</strong>
                <span class="tl-muted">{{ ev.date_display }} · {{ ev.location }}</span>
              </div>
            </div>
          </template>
        </template>

        <!-- Mode: Encounters Analysis -->
        <template v-else-if="drawerMode === 'encounters'">
          <div class="tl-drawer-meta">选择两位及以上历史人物，探测他们在相近时间与地点内的行迹交汇。</div>
          <div class="tl-person-chips">
            <button
              v-for="p in personOptions"
              :key="p.id"
              type="button"
              class="tl-person-chip"
              :class="{ 'is-active': selectedPersonIds.includes(p.id) }"
              @click="togglePersonOverlay(p.id)"
            >
              {{ p.name }}
            </button>
          </div>
          <div class="tl-drawer-actions">
            <PButton size="sm" :disabled="selectedPersonIds.length < 2 || drawerLoading" @click="runEncountersAnalysis">
              {{ drawerLoading ? '测算中…' : '测算行迹交汇' }}
            </PButton>
          </div>
          <div v-if="encountersAnalysis" class="tl-drawer-sec">
            <PEmpty
              v-if="!encountersAnalysis.encounters.length"
              title="未发现时空交汇"
              description="当前所选人物在已录入轨迹点中暂无临近交汇记录。"
            />
            <div v-else class="tl-drawer-list">
              <div
                v-for="(hit, idx) in encountersAnalysis.encounters"
                :key="idx"
                class="tl-drawer-card"
              >
                <strong>{{ hit.person_a }} × {{ hit.person_b }}</strong>
                <div class="tl-muted">
                  {{ hit.place_a }}（{{ formatHistoricalYear(hit.year_a) }}）与 {{ hit.place_b }}（{{
                    formatHistoricalYear(hit.year_b)
                  }}），相距约 {{ Math.round(hit.distance_km) }} 公里
                </div>
              </div>
            </div>
          </div>
        </template>

        <!-- Mode: Event Preview -->
        <template v-else-if="drawerMode === 'event' && selectedEvent">
          <div class="tl-drawer-meta">
            {{ selectedEvent.date_display || formatHistoricalYear(selectedEvent.start_year || 0) }} ·
            {{ selectedEvent.location }}
          </div>
          <div
            v-if="typeof selectedEvent.latitude === 'number' && typeof selectedEvent.longitude === 'number'"
            class="tl-muted"
          >
            地球坐标：{{ formatLatLngCN(selectedEvent.latitude, selectedEvent.longitude, 4) }}
          </div>
          <p class="tl-drawer-desc">{{ selectedEvent.description || selectedEvent.content }}</p>
          <div class="tl-drawer-actions">
            <PButton
              v-if="typeof selectedEvent.latitude === 'number' && typeof selectedEvent.longitude === 'number'"
              size="sm"
              variant="secondary"
              @click="
                openAnnotateAt(selectedEvent.latitude!, selectedEvent.longitude!, {
                  placeId: selectedEvent.place_id || null,
                  ancientName: selectedEvent.location,
                })
              "
            >
              在此坐标继续添加标注
            </PButton>
            <RouterLink :to="`/timeline?event=${selectedEvent.id}`" class="tl-drawer-link">
              前往纪年页查看完整词条 →
            </RouterLink>
          </div>
        </template>
      </div>
    </PSheet>

    <TimelineEntityHistorySheet
      :show="showHistorySheet"
      target-kind="geo_feature"
      :target-id="selectedTerritory?.id || ''"
      :target-title="selectedTerritory?.name || ''"
      @close="showHistorySheet = false"
      @reverted="loadSnapshot"
      @preview-geo-diff="onPreviewGeoDiff"
    />

    <PModal
      v-if="showCustomOverlayModal"
      :show="showCustomOverlayModal"
      title="粘贴 GeoJSON / KML 叠加层"
      @close="showCustomOverlayModal = false"
    >
      <div class="tl-custom-modal">
        <label class="tl-field">
          <span class="tl-field__label">图层名称（可选）</span>
          <PInput v-model="customOverlayDraft.name" placeholder="如：唐代驿道示意、个人考察路线" />
        </label>
        <div class="tl-field">
          <span class="tl-field__label">图层配色</span>
          <div class="tl-color-swatches">
            <button
              v-for="hex in CUSTOM_OVERLAY_COLORS"
              :key="hex"
              type="button"
              class="tl-color-swatch"
              :class="{ 'is-active': customOverlayDraft.color === hex }"
              :style="{ background: hex }"
              :aria-label="`选择颜色 ${hex}`"
              @click="customOverlayDraft.color = hex"
            />
          </div>
        </div>
        <label class="tl-field">
          <span class="tl-field__label">GeoJSON 或 KML 内容</span>
          <textarea
            v-model="customOverlayDraft.raw"
            rows="7"
            class="tl-custom-textarea"
            data-testid="custom-overlay-textarea"
            placeholder='支持标准 GeoJSON（FeatureCollection / Feature / Geometry）或 KML XML 文本…'
          />
        </label>
        <p v-if="customOverlayError" class="tl-custom-err">{{ customOverlayError }}</p>
        <div class="tl-custom-modal__actions">
          <PButton size="sm" variant="secondary" @click="showCustomOverlayModal = false">取消</PButton>
          <PButton size="sm" data-testid="custom-overlay-confirm-btn" @click="submitCustomOverlayDraft">
            添加到地球
          </PButton>
        </div>
      </div>
    </PModal>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PButton from '@/components/ui/PButton.vue'
import PEmpty from '@/components/ui/PEmpty.vue'
import PInput from '@/components/ui/PInput.vue'
import PModal from '@/components/ui/PModal.vue'
import PSelect from '@/components/ui/PSelect.vue'
import PSheet from '@/components/ui/PSheet.vue'
import TimelineEntityHistorySheet from '@/components/timeline/TimelineEntityHistorySheet.vue'
import TimelineGlobeAnnotatePane from '@/components/timeline/TimelineGlobeAnnotatePane.vue'
import TimelineMapCanvas, {
  type CustomOverlayLayer,
  type MapBaseLayerMode,
  type MapFocusTarget,
  type MapInteractionMode,
  type MapLanguageMode,
  type MapLayerOpacities,
  type MapProjectionMode,
  type PlaceLabelMode,
} from '@/components/timeline/TimelineMapCanvas.vue'
import TimelineSourcesEditor from '@/components/timeline/TimelineSourcesEditor.vue'
import { timelineWikiApi } from '@/api/timeline/wiki'
import { useTimelineToolsSheet } from '@/composables/timeline/useTimelineToolsSheet'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import type {
  TimelineAnalysisEncounters,
  TimelineAnalysisHeatmap,
  TimelineAnalysisPolity,
  TimelineAnalysisRegion,
  TimelineEvent,
  TimelineMapGeoFeature,
  TimelineMapLocationCandidate,
  TimelineMapPlaceItem,
  TimelineMapSnapshot,
  TimelinePerson,
  TimelinePlace,
  TimelinePlaceTraceResult,
  TimelineReverseGeocodeResult,
  TimelineSourceItem,
} from '@/types/timeline'
import { formatHistoricalYear } from '@/utils/historicalDate'
import { formatLatLngCN, parseFlexibleCoordinates } from '@/utils/mapCoordinates'
import {
  CUSTOM_OVERLAY_COLORS,
  DEFAULT_MAP_LAYER_OPACITIES,
  parseCustomGeoOverlay,
} from '@/utils/mapOverlays'

const route = useRoute()
const authStore = useAuthStore()
const toast = useToast()
const { openToolsSheet } = useTimelineToolsSheet()

const year = ref(-632)
const yearJumpInput = ref('')
const windowYears = ref(5)
const windowYearOptions = [
  { label: '仅当年', value: 0 },
  { label: '±5 年', value: 5 },
  { label: '±10 年', value: 10 },
  { label: '±30 年', value: 30 },
]

const sliderBounds = computed(() => ({
  min: Math.min(-1046, year.value - 30),
  max: Math.max(year.value > -350 ? 2026 : -221, year.value + 30),
}))

const boundaryEffectiveOptions = computed(() => [
  { label: '仅修正当前阶段轮廓', value: 'current' },
  { label: `从 ${formatHistoricalYear(year.value)} 起拆分新阶段`, value: 'split_from_year' },
  { label: '自定义起止年份', value: 'custom' },
])

function setWindowYears(val: number) {
  windowYears.value = val
  void loadSnapshot()
}

const MAP_LANGUAGE_STORAGE_KEY = 'atoman.timeline.mapLanguage'
function loadInitialMapLanguage(): MapLanguageMode {
  if (typeof window === 'undefined') return 'zh'
  try {
    const saved = window.localStorage.getItem(MAP_LANGUAGE_STORAGE_KEY)
    if (saved === 'zh' || saved === 'en' || saved === 'local') return saved
  } catch {
    // ignore storage errors
  }
  return 'zh'
}

const mapCanvasRef = ref<InstanceType<typeof TimelineMapCanvas> | null>(null)
const projectionMode = ref<MapProjectionMode>('globe')
const baseLayer = ref<MapBaseLayerMode>('satellite')
const mapLanguage = ref<MapLanguageMode>(loadInitialMapLanguage())
const placeLabelMode = ref<PlaceLabelMode>('dual')
const interactionMode = ref<MapInteractionMode>('browse')
const showLayerPanel = ref(false)
const showHeatmap = ref(false)
const isPlaying = ref(false)
let playTimer: number | null = null

function setMapLanguage(lang: MapLanguageMode) {
  mapLanguage.value = lang
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MAP_LANGUAGE_STORAGE_KEY, lang)
    } catch {
      // ignore storage errors
    }
  }
}

const layerToggles = ref({
  terrain3d: true,
  referenceLabels: true,
  territories: false,
  waterways: false,
  historicalRoutes: false,
  graticule: false,
  places: true,
  events: true,
})

const layerOpacities = ref<MapLayerOpacities>({ ...DEFAULT_MAP_LAYER_OPACITIES })

const customOverlays = ref<CustomOverlayLayer[]>([])
const customOverlayFileInput = ref<HTMLInputElement | null>(null)
const showCustomOverlayModal = ref(false)
const customOverlayError = ref('')
const customOverlayDraft = ref<{ name: string; color: string; raw: string }>({
  name: '',
  color: CUSTOM_OVERLAY_COLORS[0],
  raw: '',
})

function nextOverlayColor(): string {
  return CUSTOM_OVERLAY_COLORS[customOverlays.value.length % CUSTOM_OVERLAY_COLORS.length]
}

function triggerCustomOverlayUpload() {
  customOverlayFileInput.value?.click()
}

function openCustomOverlayModal() {
  customOverlayError.value = ''
  customOverlayDraft.value = {
    name: '',
    color: nextOverlayColor(),
    raw: '',
  }
  showCustomOverlayModal.value = true
}

function focusCustomOverlay(item: CustomOverlayLayer) {
  if (item.bounds && mapCanvasRef.value?.fitOverlayBounds) {
    mapCanvasRef.value.fitOverlayBounds(item.bounds)
  } else if (item.center) {
    triggerGlobeFly(item.center.lat, item.center.lng, 8.5, 24, false)
  }
}

function addParsedCustomOverlay(raw: string, filename?: string, name?: string, color?: string) {
  const overlay = parseCustomGeoOverlay(raw, {
    filename,
    name,
    color: color || nextOverlayColor(),
  })
  customOverlays.value.push(overlay)
  toast.success(`已叠加「${overlay.name}」（共 ${overlay.featureCount} 项要素）`)
  focusCustomOverlay(overlay)
}

async function onCustomOverlayFileSelected(event: Event) {
  const input = event.target as HTMLInputElement | null
  const file = input?.files?.[0]
  if (!file) return
  try {
    const text = await file.text()
    addParsedCustomOverlay(text, file.name)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : '导入自定义图层失败')
  } finally {
    if (input) input.value = ''
  }
}

function submitCustomOverlayDraft() {
  customOverlayError.value = ''
  try {
    const overlay = parseCustomGeoOverlay(customOverlayDraft.value.raw, {
      name: customOverlayDraft.value.name,
      color: customOverlayDraft.value.color || nextOverlayColor(),
    })
    customOverlays.value.push(overlay)
    showCustomOverlayModal.value = false
    toast.success(`已叠加「${overlay.name}」（共 ${overlay.featureCount} 项要素）`)
    focusCustomOverlay(overlay)
  } catch (err) {
    customOverlayError.value = err instanceof Error ? err.message : '解析失败，请检查内容格式'
  }
}

function removeCustomOverlay(id: string) {
  customOverlays.value = customOverlays.value.filter((item) => item.id !== id)
}

const snapshot = ref<TimelineMapSnapshot | null>(null)
const personOptions = ref<TimelinePerson[]>([])
const selectedPersonIds = ref<string[]>([])

// Locate & Annotate state
const locateInput = ref('')
const locateDropdownOpen = ref(false)
const geocodeLoading = ref(false)
const locateHintError = ref('')
const geocodeCandidates = ref<TimelineMapLocationCandidate[]>([])
let geocodeTimer: number | null = null

const pickedCoord = ref<{ lat: number; lng: number } | null>(null)
const focusTarget = ref<MapFocusTarget | null>(null)
let focusSeq = 0

const reverseInfo = ref<TimelineReverseGeocodeResult | null>(null)
const reverseLoading = ref(false)
const annotatePlaceHint = ref<{
  placeId?: string | null
  ancientName?: string
  modernName?: string
  adminPath?: string
} | null>(null)

const parsedLocateCoord = computed(() => parseFlexibleCoordinates(locateInput.value))

const drawerOpen = ref(false)
const drawerMode = ref<'annotate' | 'trace' | 'territory' | 'heatmap' | 'region' | 'encounters' | 'event'>('trace')
const drawerLoading = ref(false)

const traceResult = ref<TimelinePlaceTraceResult | null>(null)
const selectedTerritory = ref<TimelineMapGeoFeature | null>(null)
const selectedEvent = ref<TimelineEvent | null>(null)
const polityAnalysis = ref<TimelineAnalysisPolity | null>(null)
const heatmapData = ref<TimelineAnalysisHeatmap | null>(null)
const regionAnalysis = ref<TimelineAnalysisRegion | null>(null)
const encountersAnalysis = ref<TimelineAnalysisEncounters | null>(null)
const diffPreview = ref({ before: '', after: '' })
const showHistorySheet = ref(false)

const boundaryDraftGeo = ref('')
const boundarySaving = ref(false)
const boundaryError = ref('')
const boundaryForm = ref({
  effective_mode: 'current' as 'current' | 'split_from_year' | 'custom',
  valid_from_year: '',
  valid_to_year: '',
  change_note: '',
  change_summary: '',
  sources: [{ title: '', source_type: 'atlas', volume: '', quote: '', url: '' }] as TimelineSourceItem[],
})

const drawerTitle = computed(() => {
  switch (drawerMode.value) {
    case 'annotate':
      return '确认地点并添加时间标注'
    case 'trace':
      return '点地溯源与坐标核验'
    case 'territory':
      return selectedTerritory.value?.name || '疆域详情'
    case 'heatmap':
      return '事件分布热力'
    case 'region':
      return '框选区域纪年'
    case 'encounters':
      return '人物行迹交汇'
    case 'event':
      return selectedEvent.value?.title || '事件详情'
    default:
      return '时空详情'
  }
})

async function loadSnapshot() {
  try {
    snapshot.value = await timelineWikiApi.getMapSnapshot({
      year: year.value,
      window: windowYears.value,
      person_ids: selectedPersonIds.value,
    })
  } catch {
    // keep previous snapshot on transient failure
  }
}

async function fetchReverseGeocode(lat: number, lng: number) {
  reverseLoading.value = true
  try {
    reverseInfo.value = await timelineWikiApi.reverseGeocodeMapPoint(lat, lng)
  } catch {
    reverseInfo.value = null
  } finally {
    reverseLoading.value = false
  }
}

function triggerGlobeFly(lat: number, lng: number, zoom = 9.2, pitch = 44, sheetOpen = false) {
  focusSeq += 1
  focusTarget.value = {
    lat,
    lng,
    zoom,
    pitch,
    offsetRight: sheetOpen ? 520 : 0,
    seq: focusSeq,
  }
}

function openAnnotateAt(
  lat: number,
  lng: number,
  hint?: {
    placeId?: string | null
    ancientName?: string
    modernName?: string
    adminPath?: string
  } | null,
  fly = true,
) {
  const cleanCoord = {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  }
  pickedCoord.value = cleanCoord
  annotatePlaceHint.value = hint || null
  drawerMode.value = 'annotate'
  drawerOpen.value = true
  locateDropdownOpen.value = false
  if (fly) {
    triggerGlobeFly(cleanCoord.lat, cleanCoord.lng, 9.2, 44, true)
  }
  void fetchReverseGeocode(cleanCoord.lat, cleanCoord.lng)
}

function togglePickAnnotateMode() {
  if (interactionMode.value === 'pick-point') {
    interactionMode.value = 'browse'
    return
  }
  interactionMode.value = 'pick-point'
  showLayerPanel.value = false
}

function onPickedCoordinate(coord: { lat: number; lng: number }) {
  if (interactionMode.value === 'pick-point') {
    interactionMode.value = 'browse'
  }
  openAnnotateAt(coord.lat, coord.lng, null, false)
}

function onManualCoordinateUpdate(payload: { lat: number; lng: number; fly?: boolean }) {
  pickedCoord.value = { lat: payload.lat, lng: payload.lng }
  if (payload.fly) {
    triggerGlobeFly(payload.lat, payload.lng, 9.5, 44, drawerOpen.value)
  }
  void fetchReverseGeocode(payload.lat, payload.lng)
}

function onLocateInputChange() {
  locateDropdownOpen.value = true
  locateHintError.value = ''
  if (geocodeTimer) {
    window.clearTimeout(geocodeTimer)
    geocodeTimer = null
  }
  const q = locateInput.value.trim()
  if (!q || parsedLocateCoord.value) {
    geocodeCandidates.value = []
    geocodeLoading.value = false
    return
  }
  geocodeLoading.value = true
  geocodeTimer = window.setTimeout(async () => {
    try {
      geocodeCandidates.value = await timelineWikiApi.geocodeMapLocations(q, 8)
      if (!geocodeCandidates.value.length) {
        locateHintError.value = '未找到匹配地点，可直接输入经纬度（如 34.6836, 112.4536）或点击「落针标注」。'
      }
    } catch {
      geocodeCandidates.value = []
    } finally {
      geocodeLoading.value = false
    }
  }, 240)
}

async function submitLocateBar() {
  locateHintError.value = ''
  const q = locateInput.value.trim()
  if (!q) {
    togglePickAnnotateMode()
    return
  }
  if (parsedLocateCoord.value) {
    confirmCoordinateLocate(parsedLocateCoord.value.lat, parsedLocateCoord.value.lng)
    return
  }
  if (geocodeCandidates.value.length) {
    selectGeocodeCandidate(geocodeCandidates.value[0])
    return
  }
  geocodeLoading.value = true
  try {
    const hits = await timelineWikiApi.geocodeMapLocations(q, 6)
    geocodeCandidates.value = hits
    if (hits.length) {
      selectGeocodeCandidate(hits[0])
    } else {
      locateDropdownOpen.value = true
      locateHintError.value = '未找到该地名，请检查拼写或直接输入经纬度（纬度, 经度）。'
    }
  } finally {
    geocodeLoading.value = false
  }
}

function clearLocateBar() {
  locateInput.value = ''
  geocodeCandidates.value = []
  locateHintError.value = ''
  locateDropdownOpen.value = false
}

function confirmCoordinateLocate(lat: number, lng: number) {
  openAnnotateAt(lat, lng, null, true)
}

function selectGeocodeCandidate(cand: TimelineMapLocationCandidate) {
  locateInput.value =
    cand.source_kind === 'gazetteer' && cand.modern_name && cand.modern_name !== cand.name
      ? `${cand.name}（今${cand.modern_name}）`
      : cand.name
  openAnnotateAt(
    cand.latitude,
    cand.longitude,
    {
      placeId: cand.place_id || null,
      ancientName: cand.source_kind === 'gazetteer' ? cand.name : '',
      modernName: cand.modern_name || cand.name,
      adminPath: cand.admin_path,
    },
    true,
  )
}

async function onCreatedEventAnnotation(payload: { event: TimelineEvent; year: number }) {
  layerToggles.value.events = true
  year.value = payload.year
  selectedEvent.value = payload.event
  await loadSnapshot()
  drawerMode.value = 'event'
  toast.success('已在三维地球保存历史事件标注')
}

async function onCreatedTrajectoryAnnotation(payload: {
  person: TimelinePerson | null
  personId: string
  year: number
}) {
  if (payload.person && !personOptions.value.some((p) => p.id === payload.person!.id)) {
    personOptions.value = [payload.person, ...personOptions.value]
  }
  if (!selectedPersonIds.value.includes(payload.personId)) {
    selectedPersonIds.value = [...selectedPersonIds.value, payload.personId]
  }
  year.value = payload.year
  await loadSnapshot()
  toast.success('已保存人物行迹节点并在地球连线展示')
}

async function onCreatedPlaceAnnotation(payload: { place: TimelinePlace }) {
  layerToggles.value.places = true
  await loadSnapshot()
  toast.success(`已收录古今地名「${payload.place.canonical_name}」坐标`)
}

function stepYear(delta: number) {
  let next = year.value + delta
  if (next === 0) next = delta > 0 ? 1 : -1
  if (next < -4000) next = -4000
  if (next > 2099) next = 2099
  year.value = next
  void loadSnapshot()
}

function onSliderCommit() {
  if (year.value === 0) year.value = -1
  void loadSnapshot()
}

function applyYearJumpInput() {
  const parsed = Number.parseInt(yearJumpInput.value.trim(), 10)
  if (!Number.isFinite(parsed) || parsed === 0) {
    toast.warning('请输入非零历史年份（公元前请加负号，如 -632 或 208）')
    return
  }
  jumpYear(parsed)
}

function jumpYear(target: number) {
  year.value = target
  void loadSnapshot()
}

function togglePlay() {
  if (isPlaying.value) {
    isPlaying.value = false
    if (playTimer) window.clearInterval(playTimer)
    playTimer = null
    return
  }
  isPlaying.value = true
  playTimer = window.setInterval(() => {
    if (year.value >= sliderBounds.value.max) {
      togglePlay()
      return
    }
    stepYear(5)
  }, 1500)
}

function togglePersonOverlay(id: string) {
  if (selectedPersonIds.value.includes(id)) {
    selectedPersonIds.value = selectedPersonIds.value.filter((item) => item !== id)
  } else {
    selectedPersonIds.value = [...selectedPersonIds.value, id]
  }
  void loadSnapshot()
}

async function onEmptyMapClick(coord: { lat: number; lng: number }) {
  locateDropdownOpen.value = false
  showLayerPanel.value = false
  pickedCoord.value = coord
  drawerMode.value = 'trace'
  drawerOpen.value = true
  drawerLoading.value = true
  traceResult.value = null
  void fetchReverseGeocode(coord.lat, coord.lng)
  try {
    traceResult.value = await timelineWikiApi.tracePlace(coord.lat, coord.lng, year.value)
  } catch {
    traceResult.value = null
  } finally {
    drawerLoading.value = false
  }
}

function onSelectTerritory(feat: TimelineMapGeoFeature) {
  showLayerPanel.value = false
  selectedTerritory.value = feat
  polityAnalysis.value = null
  drawerMode.value = 'territory'
  drawerOpen.value = true
}

function onSelectEvent(ev: TimelineEvent) {
  showLayerPanel.value = false
  selectedEvent.value = ev
  if (typeof ev.latitude === 'number' && typeof ev.longitude === 'number') {
    pickedCoord.value = { lat: ev.latitude, lng: ev.longitude }
    triggerGlobeFly(ev.latitude, ev.longitude, 7.8, 36, true)
  }
  drawerMode.value = 'event'
  drawerOpen.value = true
}

function onSelectPlace(pl: TimelineMapPlaceItem) {
  triggerGlobeFly(pl.latitude, pl.longitude, 8.2, 38, true)
  void onEmptyMapClick({ lat: pl.latitude, lng: pl.longitude })
}

async function runHeatmapAnalysis() {
  showLayerPanel.value = false
  showHeatmap.value = true
  drawerMode.value = 'heatmap'
  drawerOpen.value = true
  drawerLoading.value = true
  try {
    heatmapData.value = await timelineWikiApi.analyzeHeatmap(year.value, Math.max(windowYears.value, 30))
  } finally {
    drawerLoading.value = false
  }
}

async function runPolityAnalysis() {
  if (!selectedTerritory.value) return
  showLayerPanel.value = false
  drawerMode.value = 'territory'
  drawerOpen.value = true
  drawerLoading.value = true
  try {
    polityAnalysis.value = await timelineWikiApi.analyzePolity(
      selectedTerritory.value.id,
      year.value,
      Math.max(windowYears.value, 15),
    )
  } finally {
    drawerLoading.value = false
  }
}

function startRegionDraw() {
  interactionMode.value = 'draw-region'
  showLayerPanel.value = false
}

async function onRegionDrawn(geojson: string) {
  interactionMode.value = 'browse'
  drawerMode.value = 'region'
  drawerOpen.value = true
  drawerLoading.value = true
  try {
    regionAnalysis.value = await timelineWikiApi.analyzeRegion({
      geojson,
      year_start: sliderBounds.value.min,
      year_end: sliderBounds.value.max,
    })
  } finally {
    drawerLoading.value = false
  }
}

function openEncountersDrawer() {
  showLayerPanel.value = false
  drawerMode.value = 'encounters'
  drawerOpen.value = true
}

async function runEncountersAnalysis() {
  if (selectedPersonIds.value.length < 2) return
  drawerLoading.value = true
  try {
    encountersAnalysis.value = await timelineWikiApi.analyzeEncounters({
      person_ids: selectedPersonIds.value,
      radius_km: 120,
      year_tolerance: 30,
    })
  } finally {
    drawerLoading.value = false
  }
}

function startBoundaryEdit() {
  if (!selectedTerritory.value) return
  boundaryError.value = ''
  boundaryDraftGeo.value = JSON.stringify(selectedTerritory.value.geometry)
  boundaryForm.value = {
    effective_mode: 'current',
    valid_from_year: String(selectedTerritory.value.valid_from_year),
    valid_to_year: String(selectedTerritory.value.valid_to_year),
    change_note: selectedTerritory.value.change_note || '',
    change_summary: '',
    sources: selectedTerritory.value.sources?.length
      ? selectedTerritory.value.sources.map((s) => ({ ...s }))
      : [{ title: '', source_type: 'atlas', volume: '', quote: '', url: '' }],
  }
  interactionMode.value = 'edit-boundary'
}

function onBoundaryDraftChanged(geojson: string) {
  boundaryDraftGeo.value = geojson
  if (selectedTerritory.value) {
    diffPreview.value = {
      before: JSON.stringify(selectedTerritory.value.geometry),
      after: geojson,
    }
  }
}

function cancelBoundaryEdit() {
  interactionMode.value = 'browse'
  diffPreview.value = { before: '', after: '' }
}

async function saveBoundaryEdit() {
  if (!selectedTerritory.value) return
  boundaryError.value = ''
  const validSources = boundaryForm.value.sources.filter((s) => s.title.trim() !== '')
  if (!validSources.length) {
    boundaryError.value = '请至少填写一条史料或地图集出处。'
    return
  }
  if (!boundaryForm.value.change_summary.trim()) {
    boundaryError.value = '请填写边界修改原因。'
    return
  }
  boundarySaving.value = true
  try {
    await timelineWikiApi.updateGeoFeature(selectedTerritory.value.id, {
      geojson: boundaryDraftGeo.value,
      effective_mode: boundaryForm.value.effective_mode,
      split_year: boundaryForm.value.effective_mode === 'split_from_year' ? year.value : null,
      valid_from_year:
        boundaryForm.value.effective_mode === 'custom' ? Number(boundaryForm.value.valid_from_year) : null,
      valid_to_year:
        boundaryForm.value.effective_mode === 'custom' ? Number(boundaryForm.value.valid_to_year) : null,
      change_note: boundaryForm.value.change_note.trim(),
      change_summary: boundaryForm.value.change_summary.trim(),
      sources: validSources,
    })
    interactionMode.value = 'browse'
    diffPreview.value = { before: '', after: '' }
    await loadSnapshot()
  } catch (err) {
    boundaryError.value = err instanceof Error ? err.message : '保存边界失败，请检查轮廓是否自相交。'
  } finally {
    boundarySaving.value = false
  }
}

function openTerritoryHistory() {
  if (!selectedTerritory.value) return
  showHistorySheet.value = true
}

function onPreviewGeoDiff(payload: { before: string; after: string }) {
  diffPreview.value = payload
  showHistorySheet.value = false
}

function closeDrawer() {
  drawerOpen.value = false
  if (interactionMode.value === 'edit-boundary') cancelBoundaryEdit()
}

onMounted(async () => {
  const qYear = Number(route.query.year)
  if (Number.isFinite(qYear) && qYear !== 0) year.value = qYear
  if (typeof route.query.person_ids === 'string' && route.query.person_ids.trim()) {
    selectedPersonIds.value = route.query.person_ids
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }
  const qLat = Number(route.query.lat)
  const qLng = Number(route.query.lng)
  if (Number.isFinite(qLat) && Number.isFinite(qLng) && Math.abs(qLat) <= 90 && Math.abs(qLng) <= 180) {
    openAnnotateAt(qLat, qLng, null, true)
  }

  await Promise.all([
    loadSnapshot(),
    timelineWikiApi
      .listPersons({ limit: 50 })
      .then((res) => {
        personOptions.value = res.data || []
      })
      .catch(() => {}),
  ])
})

onBeforeUnmount(() => {
  if (playTimer) window.clearInterval(playTimer)
  if (geocodeTimer) window.clearTimeout(geocodeTimer)
})
</script>

<style scoped>
.tl-map-workspace {
  position: relative;
  height: calc(100vh - var(--a-topbar-height, 3.5rem));
  display: flex;
  flex-direction: column;
  background: #070b14;
  overflow: hidden;
}

.tl-map-stage {
  position: relative;
  flex: 1;
  min-height: 0;
}

/* 1. Top-Left Search & Locate Bar */
.tl-locate-bar {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  z-index: 6;
  width: min(36rem, calc(100% - 14.5rem));
}

.tl-locate-bar.is-drawer-open {
  max-width: calc(100% - var(--a-comment-sheet-width, 32rem) - 1.5rem);
}

.tl-locate-bar__main {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.42rem;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
}

.tl-locate-bar__input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--a-color-fg);
  font-size: 0.82rem;
  padding: 0.25rem 0.35rem;
}

.tl-locate-bar__clear {
  border: none;
  background: transparent;
  color: var(--a-color-muted);
  font-size: 0.78rem;
  padding: 0.2rem 0.35rem;
  cursor: pointer;
}

.tl-locate-dropdown {
  margin-top: 0.35rem;
  max-height: 20rem;
  overflow-y: auto;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  display: flex;
  flex-direction: column;
}

.tl-locate-item {
  border: none;
  border-bottom: 1px solid var(--a-color-border-soft);
  background: #ffffff;
  padding: 0.6rem 0.8rem;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}

.tl-locate-item:last-child { border-bottom: none; }
.tl-locate-item:hover { background: var(--a-color-surface); }
.tl-locate-item--coord { background: #fdfbf4; }
.tl-locate-item__top { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; font-size: 0.82rem; color: var(--a-color-fg); }
.tl-locate-item__sub { font-size: 0.74rem; color: var(--a-color-muted); font-variant-numeric: tabular-nums; }
.tl-locate-badge { display: inline-block; padding: 0.1rem 0.4rem; border-radius: 3px; background: #eff6ff; color: #1d4ed8; font-size: 0.7rem; font-weight: 600; }
.tl-locate-badge--ancient { background: #fef3c7; color: #92400e; }
.tl-locate-badge--coord { background: var(--a-color-fg); color: var(--a-color-bg); }
.tl-locate-status { padding: 0.65rem 0.8rem; font-size: 0.78rem; color: var(--a-color-muted); }
.tl-locate-status--err { color: var(--a-color-danger); }

.tl-map-changes-chip {
  margin-top: 0.4rem;
  max-width: 100%;
  padding: 0.36rem 0.68rem;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  font-size: 0.75rem;
  color: var(--a-color-fg);
}

/* 2. Top-Right Collapsible Controls */
.tl-map-hud-tr {
  position: absolute;
  top: 0.75rem;
  right: 0.75rem;
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.45rem;
}

.tl-map-hud-tr__btns {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.tl-map-dock {
  width: min(19.5rem, calc(100vw - 1.5rem));
  max-height: calc(100vh - 12rem);
  overflow-y: auto;
  padding: 0.85rem;
  background: #ffffff;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-card);
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.tl-map-dock__section { display: flex; flex-direction: column; gap: 0.45rem; }
.tl-map-dock__title { font-size: 0.78rem; font-weight: 600; color: var(--a-color-fg); }

.tl-seg {
  display: inline-flex;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  overflow: hidden;
  background: #ffffff;
}

.tl-seg--full {
  width: 100%;
  display: flex;
}

.tl-seg--full .tl-seg__btn {
  flex: 1;
}

.tl-seg__btn {
  border: none;
  border-right: 1px solid var(--a-color-border-soft);
  background: transparent;
  color: var(--a-color-muted);
  padding: 0.36rem 0.6rem;
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
}

.tl-seg__btn:last-child { border-right: none; }
.tl-seg__btn.is-active { background: var(--a-color-fg); color: var(--a-color-bg); }

.tl-check { display: flex; align-items: center; gap: 0.45rem; font-size: 0.78rem; cursor: pointer; }
.tl-layer-item { display: flex; flex-direction: column; gap: 0.25rem; }
.tl-opacity-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding-left: 1.3rem;
  font-size: 0.72rem;
  color: var(--a-color-muted);
}
.tl-opacity-slider { flex: 1; min-width: 0; accent-color: var(--a-color-fg); }
.tl-opacity-val { width: 2.3rem; text-align: right; font-variant-numeric: tabular-nums; }
.tl-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}
.tl-custom-list { display: flex; flex-direction: column; gap: 0.45rem; }
.tl-custom-item {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.45rem 0.55rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}
.tl-custom-item__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}
.tl-custom-item__name {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tl-custom-item__actions { display: inline-flex; align-items: center; gap: 0.35rem; flex-shrink: 0; }
.tl-custom-btn {
  border: none;
  background: transparent;
  color: var(--a-color-fg);
  font-size: 0.72rem;
  cursor: pointer;
  padding: 0.1rem 0.25rem;
}
.tl-custom-btn--danger { color: var(--a-color-danger); }
.tl-custom-modal { display: flex; flex-direction: column; gap: 0.85rem; }
.tl-color-swatches { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
.tl-color-swatch {
  width: 1.4rem;
  height: 1.4rem;
  border-radius: var(--a-radius-control);
  border: 2px solid transparent;
  cursor: pointer;
}
.tl-color-swatch.is-active { border-color: var(--a-color-fg); }
.tl-custom-textarea {
  width: 100%;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--a-color-border-soft);
  border-radius: var(--a-radius-control);
  background: var(--a-color-bg);
  color: var(--a-color-fg);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.78rem;
  line-height: 1.5;
  resize: vertical;
}
.tl-custom-err { margin: 0; font-size: 0.78rem; color: var(--a-color-danger); }
.tl-custom-modal__actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
.tl-analysis-btns { display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem; }
.tl-dock-tip { font-size: 0.75rem; color: var(--a-color-muted); }
.tl-text-btn { border: none; background: transparent; color: var(--a-color-danger); cursor: pointer; margin-left: 0.35rem; }
.tl-person-chips { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.tl-person-chip { padding: 0.24rem 0.52rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: #ffffff; color: var(--a-color-fg); font-size: 0.75rem; cursor: pointer; }
.tl-person-chip.is-active { background: var(--a-color-fg); color: var(--a-color-bg); border-color: var(--a-color-fg); }

/* 3. Bottom Unified Time Bar */
.tl-map-hud-bottom {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
  padding: 0.55rem 0.9rem calc(0.55rem + var(--a-content-bottom-offset, 0px));
  background: #ffffff;
  border-top: 1px solid var(--a-color-border-soft);
  z-index: 4;
}

.tl-map-hud__year-badge {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35rem;
  padding: 0.25rem 0.6rem;
  border: 1px solid var(--a-color-fg);
  border-radius: var(--a-radius-control);
  background: var(--a-color-surface);
}

.tl-map-hud__year-main { font-size: 0.88rem; font-weight: 600; }
.tl-map-hud__year-sub,
.tl-map-hud__regnal { font-size: 0.74rem; color: var(--a-color-muted); }

.tl-scrubber-controls,
.tl-scrubber-window {
  display: flex;
  align-items: center;
  gap: 0.38rem;
  flex-wrap: wrap;
}

.tl-scrubber-slider { flex: 1 1 11rem; accent-color: var(--a-color-fg); }
.tl-year-jump { display: inline-flex; align-items: center; gap: 0.25rem; }
.tl-year-jump__input { width: 7rem; height: var(--a-control-height-sm, 2rem); padding: 0 0.5rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: #ffffff; font-size: 0.76rem; }

.tl-map-drawer { padding: 1rem 1.25rem 2rem; display: flex; flex-direction: column; gap: 1rem; }
.tl-trace-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; flex-wrap: wrap; padding: 0.75rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-surface); }
.tl-trace-head__coord { font-size: 0.86rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.tl-drawer-state { padding: 2rem 0; text-align: center; color: var(--a-color-muted); font-size: 0.84rem; }
.tl-drawer-meta { font-size: 0.8rem; color: var(--a-color-muted); }
.tl-drawer-desc { margin: 0; font-size: 0.86rem; line-height: 1.65; }
.tl-drawer-actions { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.tl-drawer-sec { display: flex; flex-direction: column; gap: 0.5rem; }
.tl-drawer-sec h3 { margin: 0; font-size: 0.85rem; font-weight: 600; }
.tl-drawer-list { display: flex; flex-direction: column; gap: 0.45rem; }
.tl-drawer-card { padding: 0.65rem 0.8rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-control); background: #ffffff; font-size: 0.82rem; display: flex; flex-direction: column; gap: 0.25rem; }
.tl-drawer-card--link { color: var(--a-color-fg); text-decoration: none; }
.tl-drawer-card--link:hover { border-color: var(--a-color-fg); }
.tl-drawer-card__head { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
.tl-drawer-card__desc { margin: 0; font-size: 0.78rem; color: var(--a-color-muted); }
.tl-drawer-link { color: var(--a-color-fg); font-size: 0.84rem; font-weight: 500; text-decoration: underline; }
.tl-swatch { width: 0.65rem; height: 0.65rem; border-radius: 2px; display: inline-block; }
.tl-boundary-form { padding: 0.85rem; border: 1px solid var(--a-color-border-soft); border-radius: var(--a-radius-card); background: var(--a-color-surface); display: flex; flex-direction: column; gap: 0.75rem; }
.tl-boundary-form__tip { font-size: 0.78rem; color: var(--a-color-muted); line-height: 1.5; }
.tl-field { display: flex; flex-direction: column; gap: 0.35rem; }
.tl-field__label { font-size: 0.78rem; font-weight: 500; }
.tl-field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
.tl-muted { color: var(--a-color-muted); font-size: 0.76rem; }
.tl-error { margin: 0; color: var(--a-color-danger); font-size: 0.78rem; }

@media (max-width: 768px) {
  .tl-map-workspace {
    height: calc(100dvh - var(--a-topbar-height, 52px) - var(--a-content-bottom-offset, 56px));
    min-height: 22rem;
  }

  .tl-locate-bar {
    top: 0.5rem;
    left: 0.5rem;
    width: calc(100% - 1rem);
  }

  .tl-locate-bar__main {
    flex-wrap: nowrap;
    padding: 0.26rem 0.35rem;
    gap: 0.25rem;
  }

  .tl-locate-bar__input {
    flex: 1 1 auto;
    font-size: 0.76rem;
    padding: 0.2rem 0.25rem;
  }

  .tl-map-changes-chip {
    display: none;
  }

  .tl-map-hud-tr {
    top: 3.35rem;
    right: 0.5rem;
  }

  .tl-map-hud__regnal {
    display: none;
  }

  .tl-map-hud-bottom {
    padding: 0.42rem 0.55rem calc(0.42rem + var(--a-content-bottom-offset, 0px));
    gap: 0.35rem;
  }

  .tl-scrubber-decade {
    display: none;
  }

  .tl-scrubber-slider {
    flex: 1 1 100%;
    order: 3;
    height: 1.25rem;
  }

  .tl-scrubber-window {
    width: 100%;
    justify-content: space-between;
    order: 4;
    gap: 0.3rem;
  }

  .tl-year-jump__input {
    width: 4.4rem;
    padding: 0 0.35rem;
  }
}
</style>
