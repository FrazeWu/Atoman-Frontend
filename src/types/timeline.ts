import type { User } from "./user";

export interface TimelineSourceItem {
	title: string;
	source_type?: string; // classical / paper / atlas / archaeology / web
	volume?: string;
	quote?: string;
	url?: string;
}

export interface TimelineHistoricalDateInput {
	year: number;
	month?: number | null;
	day?: number | null;
	season?: string;
	precision?: string; // day / month / season / year / decade / century
	circa?: boolean;
	calendar_text?: string;
}

export interface TimelineAlternativeDate {
	id?: string;
	target_kind?: string;
	target_id?: string;
	label: string;
	start_year: number;
	start_month?: number | null;
	start_day?: number | null;
	start_season?: string;
	start_precision?: string;
	start_circa?: boolean;
	calendar_text?: string;
	end_year?: number | null;
	sources?: TimelineSourceItem[];
}

export interface TimelineEventParticipant {
	id?: string;
	participant_kind: "person" | "polity";
	participant_id: string;
	name?: string;
	role?: string;
}

export interface TimelineEventRelation {
	id: string;
	source_event_id: string;
	target_event_id: string;
	other_event_id?: string;
	other_title?: string;
	other_year?: number;
	relation_type: "causes" | "precedes" | "triggers" | "relates_to";
	description?: string;
}

export interface TimelinePersonAlias {
	id?: string;
	person_id?: string;
	alias: string;
	alias_type: string; // given / courtesy / posthumous / title / other
}

export interface TimelinePolityAlias {
	id?: string;
	polity_id?: string;
	alias: string;
}

export interface TimelinePlaceName {
	id?: string;
	place_id?: string;
	name: string;
	era_label?: string;
	polity_id?: string | null;
	valid_from_year?: number | null;
	valid_to_year?: number | null;
	is_modern?: boolean;
	sources?: TimelineSourceItem[];
}

export interface TimelinePlace {
	id: string;
	user_id: string;
	canonical_name: string;
	modern_name: string;
	modern_admin_path: string;
	place_type: string;
	latitude: number;
	longitude: number;
	description: string;
	sources: TimelineSourceItem[];
	protection_level: string;
	redirect_to?: string | null;
	names?: TimelinePlaceName[];
	created_at: string;
	updated_at: string;
}

export interface TimelinePolity {
	id: string;
	user_id: string;
	name: string;
	polity_type: string;
	start_year: number;
	end_year: number;
	capital_place_id?: string | null;
	color_hex: string;
	description: string;
	sources: TimelineSourceItem[];
	protection_level: string;
	redirect_to?: string | null;
	aliases?: TimelinePolityAlias[];
	created_at: string;
	updated_at: string;
}

export interface TimelineFusedTrajectoryStop {
	id: string;
	source_kind: "manual" | "event";
	event_id?: string;
	place_id?: string;
	place_name: string;
	start_year: number;
	start_sort_key: number;
	date_display: string;
	end_display?: string;
	age_at_stop?: number | null;
	latitude: number;
	longitude: number;
	route_geojson?: string;
	source?: string;
	note?: string;
	title?: string;
}

export interface TimelineEvent {
	id: string;
	user_id: string;
	user?: User;
	title: string;
	description: string;
	content: string;
	event_date: string;
	end_date?: string;
	start_year?: number;
	start_month?: number | null;
	start_day?: number | null;
	start_season?: string;
	start_precision?: string;
	start_circa?: boolean;
	start_calendar_text?: string;
	start_sort_key?: number;
	end_year?: number | null;
	end_month?: number | null;
	end_day?: number | null;
	end_season?: string;
	end_precision?: string;
	end_circa?: boolean;
	end_calendar_text?: string;
	end_sort_key?: number | null;
	date_display?: string;
	location: string;
	place_id?: string | null;
	polity_id?: string | null;
	parent_event_id?: string | null;
	latitude?: number | null;
	longitude?: number | null;
	source: string;
	sources?: TimelineSourceItem[];
	category: string;
	category_label?: string;
	tags: string[];
	is_public: boolean;
	protection_level?: string;
	redirect_to?: string | null;
	redirected_from?: string | null;
	place?: TimelinePlace | null;
	polity?: TimelinePolity | null;
	alternative_dates?: TimelineAlternativeDate[];
	participants?: TimelineEventParticipant[];
	outgoing_links?: TimelineEventRelation[];
	incoming_links?: TimelineEventRelation[];
	created_at: string;
	updated_at: string;
}

export interface TimelinePerson {
	id: string;
	user_id: string;
	user?: User;
	name: string;
	bio: string;
	birth_date?: string;
	death_date?: string;
	birth_year?: number | null;
	birth_month?: number | null;
	birth_day?: number | null;
	birth_precision?: string;
	birth_circa?: boolean;
	birth_calendar_text?: string;
	death_year?: number | null;
	death_month?: number | null;
	death_day?: number | null;
	death_precision?: string;
	death_circa?: boolean;
	death_calendar_text?: string;
	polity_id?: string | null;
	polity?: TimelinePolity | null;
	sources?: TimelineSourceItem[];
	tags: string[];
	is_public: boolean;
	protection_level?: string;
	redirect_to?: string | null;
	redirected_from?: string | null;
	matched_alias?: string;
	aliases?: TimelinePersonAlias[];
	locations?: PersonLocation[];
	participated_events?: TimelineEvent[];
	trajectory?: TimelineFusedTrajectoryStop[];
	created_at: string;
	updated_at: string;
}

export interface PersonLocation {
	id: string;
	person_id: string;
	date: string;
	end_date?: string;
	start_year?: number;
	start_month?: number | null;
	start_day?: number | null;
	start_season?: string;
	start_precision?: string;
	start_circa?: boolean;
	start_calendar_text?: string;
	start_sort_key?: number;
	end_year?: number | null;
	place_name: string;
	place_id?: string | null;
	event_id?: string | null;
	latitude: number;
	longitude: number;
	route_geojson?: string;
	source: string;
	sources?: TimelineSourceItem[];
	note: string;
	created_at: string;
	updated_at: string;
}

export interface TimelineRevision {
	id: string;
	event_id: string;
	editor_id: string;
	editor?: User;
	title: string;
	description: string;
	content: string;
	event_date: string;
	end_date?: string;
	location: string;
	source: string;
	sources?: TimelineSourceItem[];
	change_summary?: string;
	category: string;
	is_public: boolean;
	created_at: string;
	updated_at: string;
}

export interface TimelineCollectionResolvedEvent {
	item_id?: string;
	curator_note?: string;
	age_at_event?: number | null;
	event: TimelineEvent;
}

export interface TimelineCollectionTrack {
	id: string;
	collection_id: string;
	title: string;
	track_kind: "manual" | "dynamic" | "person";
	person_id?: string | null;
	person_name?: string;
	birth_year?: number | null;
	polity_id?: string | null;
	color_hex: string;
	filter_json?: Record<string, unknown>;
	sort_order: number;
	events: TimelineCollectionResolvedEvent[];
}

export interface TimelineCollection {
	id: string;
	user_id: string;
	slug: string;
	title: string;
	subtitle?: string;
	summary?: string;
	cover_year_start?: number | null;
	cover_year_end?: number | null;
	default_view_mode: "lanes" | "chronicle" | "causal";
	featured: boolean;
	sources?: TimelineSourceItem[];
	protection_level: string;
	resolved_tracks?: TimelineCollectionTrack[];
	relations?: TimelineEventRelation[];
	min_year?: number;
	max_year?: number;
	created_at: string;
	updated_at: string;
}

export interface TimelineGeoLayer {
	id: string;
	slug: string;
	name: string;
	layer_kind: "polity_territory" | "waterway" | "settlement" | "coast";
	description?: string;
	min_year: number;
	max_year: number;
	default_visible: boolean;
	sort_order: number;
}

export interface TimelineMapGeoFeature {
	id: string;
	layer_id: string;
	layer_kind: string;
	polity_id?: string | null;
	name: string;
	modern_name?: string;
	valid_from_year: number;
	valid_to_year: number;
	color_hex: string;
	geometry_type: string;
	geometry: Record<string, unknown>;
	change_note?: string;
	protection_level: string;
	sources?: TimelineSourceItem[];
}

export interface TimelineMapPlaceItem {
	id: string;
	canonical_name: string;
	active_name: string;
	modern_name: string;
	modern_admin_path: string;
	place_type: string;
	latitude: number;
	longitude: number;
}

export interface TimelineMapTrajectoryOverlay {
	person_id: string;
	name: string;
	polity_id?: string | null;
	color_hex: string;
	stops: TimelineFusedTrajectoryStop[];
}

export interface TimelineMapSnapshot {
	year: number;
	year_label: string;
	ganzhi: string;
	regnal_notes: string[];
	window: number;
	range_start: number;
	range_end: number;
	layers: TimelineGeoLayer[];
	territories: TimelineMapGeoFeature[];
	waterways: TimelineMapGeoFeature[];
	places: TimelineMapPlaceItem[];
	events: TimelineEvent[];
	trajectories: TimelineMapTrajectoryOverlay[];
	year_changes: string[];
}

export interface TimelinePlaceTraceResult {
	latitude: number;
	longitude: number;
	polity_history: Array<{
		feature_id: string;
		polity_id?: string | null;
		name: string;
		color_hex: string;
		valid_from_year: number;
		valid_to_year: number;
		change_note?: string;
	}>;
	nearby_places: TimelinePlace[];
	nearby_events: TimelineEvent[];
	passing_persons: Array<{
		person_id: string;
		name: string;
		place_name: string;
		year: number;
		date_label: string;
		distance_km: number;
	}>;
}

export interface TimelineAnalysisHeatmap {
	total_events: number;
	range_start: number;
	range_end: number;
	points: Array<{ latitude: number; longitude: number; weight: number; location: string }>;
	category_breakdown: Array<{ category: string; label: string; color: string; count: number }>;
}

export interface TimelineAnalysisPolity {
	feature: TimelineMapGeoFeature;
	range_start: number;
	range_end: number;
	events_count: number;
	places_count: number;
	persons_count: number;
	category_breakdown: Array<{ category: string; label: string; count: number }>;
	events: TimelineEvent[];
	places: TimelinePlace[];
	persons: Array<{ id: string; name: string }>;
}

export interface TimelineAnalysisRegion {
	events_count: number;
	places_count: number;
	events: TimelineEvent[];
	places: TimelinePlace[];
}

export interface TimelineAnalysisEncounters {
	radius_km: number;
	year_tolerance: number;
	series_count: number;
	encounters: Array<{
		person_a: string;
		person_a_id: string;
		person_b: string;
		person_b_id: string;
		place_a: string;
		place_b: string;
		year_a: number;
		year_b: number;
		year_gap: number;
		distance_km: number;
		latitude: number;
		longitude: number;
		shared_epoch: boolean;
	}>;
}

export interface TimelineEntityRevision {
	id: string;
	target_kind: string;
	kind_label?: string;
	target_id: string;
	target_title: string;
	version_number: number;
	edit_type: "create" | "edit" | "revert" | "merge" | "import";
	change_summary: string;
	sources: TimelineSourceItem[];
	editor?: User;
	has_geo_diff?: boolean;
	before_geojson?: string;
	after_geojson?: string;
	reverted_from_id?: string | null;
	created_at: string;
}

export interface TimelineRecentChangeItem {
	id: string;
	entry_type: string;
	target_kind: string;
	kind_label: string;
	target_id: string;
	target_title: string;
	version_number: number;
	edit_type: string;
	change_summary: string;
	sources: TimelineSourceItem[];
	editor?: User;
	has_geo_diff: boolean;
	before_geojson?: string;
	after_geojson?: string;
	locked: boolean;
	created_at: string;
}

export interface TimelineImportValidation {
	valid: boolean;
	counts: {
		places: number;
		polities: number;
		persons: number;
		events: number;
	};
	errors: string[];
	warnings: Array<{
		kind: string;
		key: string;
		title: string;
		existing_id: string;
		message: string;
	}>;
	parsed_events?: Array<Record<string, unknown>>;
}

export interface TimelineImportBatch {
	id: string;
	user_id: string;
	user?: User;
	title: string;
	format: string;
	status: "committed" | "rolled_back";
	summary?: Record<string, unknown>;
	created_at: string;
	rolled_back_at?: string | null;
}

export interface TimelineEraConvertResult {
	input_year: number;
	year_label: string;
	ganzhi: string;
	matches: string[];
}

export interface TimelineYearCrossSection {
	year: number;
	year_label: string;
	ganzhi: string;
	regnal_notes: string[];
	events: TimelineEvent[];
	alive_persons: Array<{
		id: string;
		name: string;
		age?: number | null;
		birth_year?: number | null;
		death_year?: number | null;
		bio: string;
	}>;
	active_polities: TimelinePolity[];
}

export interface TimelinePersonGraph {
	nodes: Array<{
		id: string;
		name: string;
		birth_year?: number | null;
		death_year?: number | null;
		polity_id?: string;
	}>;
	edges: Array<{
		id: string;
		source: string;
		target: string;
		label: string;
		event_id?: string;
		relation_by: string;
	}>;
}

export interface TimelineBacklinkItem {
	source_type: string;
	source_id: string;
	title: string;
	excerpt?: string;
	path: string;
}

export interface TimelineMapLocationCandidate {
	source_kind: "gazetteer" | "world";
	place_id?: string | null;
	name: string;
	modern_name: string;
	admin_path: string;
	category_label: string;
	latitude: number;
	longitude: number;
}

export interface TimelineReverseGeocodeResult {
	latitude: number;
	longitude: number;
	modern_name: string;
	admin_path: string;
	display_name: string;
	nearest_place?: {
		id: string;
		canonical_name: string;
		modern_name: string;
		modern_admin_path: string;
		distance_km: number;
	} | null;
}
