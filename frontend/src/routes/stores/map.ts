import { h3Protocol, terminateH3Worker } from '$routes/map/protocol/vector/h3';
import {
	planeGridProtocol,
	terminatePlaneGridWorker
} from '$routes/map/protocol/vector/plane-grid';
import { s2Protocol, terminateS2Worker } from '$routes/map/protocol/vector/s2';
import type { CSSCursor } from '$routes/map/types';
import { ensureContourProtocol, releaseContourProtocol } from '$routes/map/utils/contours/runtime';
import { preserveDrawStyle } from '$routes/map/utils/draw/style';
import maplibregl from '$routes/map/utils/maplibre';
import type {
	AllLayoutProperties,
	AnimationOptions,
	Coordinates,
	EaseToOptions,
	FilterSpecification,
	FlyToOptions,
	GeoJSONSource,
	ImageSource,
	LngLat,
	LngLatBoundsLike,
	MapGeoJSONFeature,
	MapLibreEvent,
	MapMouseEvent,
	Marker,
	PointLike,
	QueryRenderedFeaturesOptions,
	RasterTileSource,
	StyleSetterOptions,
	StyleSpecification
} from '$routes/map/utils/maplibre';
import { POINT_CLOUD_LAYER_ID } from '$routes/map/utils/pointcloud/constants';
import type { PointCloudLayerManager } from '$routes/map/utils/pointcloud/layer-manager';
import { createLazyMapLayer } from '$routes/map/utils/runtime/lazy-map-layer';
import { createLazyResource } from '$routes/map/utils/runtime/lazy-resource';
import { getModelOverlayBeforeId } from '$routes/map/utils/three/model-overlay-order';
import { TILES_3D_LAYER_ID } from '$routes/map/utils/tiles3d/constants';
import type { Tiles3DLayerManager } from '$routes/map/utils/tiles3d/layer-manager';
import { GEOZARR_VOXEL_LAYER_ID } from '$routes/map/utils/voxel/constants';
import type { GeoZarrVoxelLayerManager } from '$routes/map/utils/voxel/layer-manager';
import type { VoxelSpec } from '$routes/map/utils/voxel/spec';
import { showNotification } from '$routes/stores/notification';
import { Protocol } from 'pmtiles';
import { type Writable, writable } from 'svelte/store';

import type { MorivisLayerEntry } from '$routes/map/data/types';
import type { Opacity } from '$routes/map/data/types';
import { getMapParams, set3dParams, setMapParams } from '$routes/map/utils/platform/url-params';
import { isDebugMode, selectedHighlightData } from '$routes/stores';
import turfBbox from '@turf/bbox';
import { debounce } from 'es-toolkit';
import { get } from 'svelte/store';

import { cogProtocol, terminateCogWorkerPool } from '$routes/map/protocol/cog';
import { geozarrProtocol } from '$routes/map/protocol/geozarr';
import { demProtocol, terminateDemWorkerPool } from '$routes/map/protocol/raster';
import {
	regionalMeshProtocol,
	terminateRegionalMeshWorker
} from '$routes/map/protocol/vector/regional-mesh';
import { terminateTileIndexWorker, tileIndexProtocol } from '$routes/map/protocol/vector/tileindex';
// import { terrainProtocol } from '$routes/map/protocol/terrain';
import markerPngIcon from '$lib/icons/marker.png';
import poiTopIcon from '$lib/icons/poi_top.png';
import {
	ensureHighlightAnimationImages,
	HighlightLayerRegistry,
	isHighlightLayerId,
	scheduleHighlightAnimationWarmup
} from '$routes/map/utils/layers/highlight';
import { configureInertialScrollZoom } from '$routes/map/utils/platform/inertial-scroll-zoom';
import {
	createMapOptions,
	DRAG_PITCH_DEGREES_PER_PIXEL,
	DRAG_ROTATE_DEGREES_PER_PIXEL
} from '$routes/map/utils/platform/map-options';
import { fetchWithDevProxy, resolveRequestUrl } from '$routes/map/utils/platform/request';

import { MAP_ANIMATION_DURATION, MAP_EASING } from '$routes/constants';
import {
	WEB_MERCATOR_MAX_LAT,
	WEB_MERCATOR_MAX_LNG,
	WEB_MERCATOR_MIN_LAT,
	WEB_MERCATOR_MIN_LNG
} from '$routes/map/data/entries/_meta_data/_bounds';
import {
	type AnyTiles3DEntry,
	type DeckVectorEntry,
	type MeshEntry,
	type MeshStyle,
	type PointCloudEntry,
	type ThreeModelEntry,
	type Tiles3DMeshStyleEntry
} from '$routes/map/data/types/model';
import { mbtilesProtocol } from '$routes/map/protocol/mbtiles';
import {
	LOCAL_RASTER_TILE_PROTOCOL,
	requestLocalRasterTile
} from '$routes/map/protocol/raster/local-tiles';
import {
	esriFeatureProtocol,
	terminateEsriFeatureWorker
} from '$routes/map/protocol/vector/esri-feature';
import { geojsonProtocol, terminateGeojsonWorker } from '$routes/map/protocol/vector/geojson';
import { LOCAL_MVT_PROTOCOL, requestLocalMvt } from '$routes/map/protocol/vector/local-mvt';
import {
	ogcFeatureProtocol,
	terminateOgcFeatureWorker
} from '$routes/map/protocol/vector/ogc-feature';
import {
	terminateWfsFeatureWorker,
	wfsFeatureProtocol
} from '$routes/map/protocol/vector/wfs-feature';

import {
	buildGlbExportFilename,
	downloadArrayBufferAsGlb,
	downloadBlobUrlAsGlb
} from '$routes/map/utils/formats/export/model';

import {
	clearAllCogViewportImages,
	terminateCogViewportRuntime
} from '$routes/map/utils/formats/geotiff/cog-runtime';
import { NetCDFDataCache } from '$routes/map/utils/formats/netcdf/cache';
import { clearAllWcsViewportImages } from '$routes/map/utils/formats/wcs/runtime';
import {
	isGeneratedPoiIconId,
	resolveMissingStyleImage,
	warmupGeneratedPoiIconWorker
} from '$routes/map/utils/icon';
import { isPointInBbox } from '$routes/map/utils/map/bbox';
import { getSinglePointFocus } from '$routes/map/utils/map/focus-layer';

import { checkMobile, checkPc } from '$routes/map/utils/platform/viewport';
import {
	getThreeJsManager,
	loadThreeJsManager,
	syncThreeGroupVisibility
} from '$routes/map/utils/three/lazy-manager';
import type { LayersList } from '@deck.gl/core';
import type { MapboxOverlay } from '@deck.gl/mapbox';
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry } from 'geojson';

const deckRuntime = createLazyResource(() => import('$routes/map/utils/deck/runtime'));
const reportRuntimeError = (error: unknown) => {
	console.error('3D runtime load failed:', error);
	showNotification(
		'3D描画の読み込みに失敗しました。通信状態を確認し、再度表示してください。',
		'error'
	);
};

const pmtilesProtocol = new Protocol();
maplibregl.addProtocol('pmtiles', pmtilesProtocol.tile);
maplibregl.addProtocol(LOCAL_MVT_PROTOCOL, requestLocalMvt);
maplibregl.addProtocol(LOCAL_RASTER_TILE_PROTOCOL, requestLocalRasterTile);

// webgl(dem)プロトコルは必要時に動的に登録/解除
const webglProt = demProtocol('webgl');
let _webglProtocolRegistered = false;

const ensureDemProtocol = () => {
	if (!_webglProtocolRegistered) {
		maplibregl.addProtocol(webglProt.protocolName, webglProt.request);
		_webglProtocolRegistered = true;
	}
};

// 地図の移動中に特定のクラスをHTML要素に追加して、アニメーションを一時停止するための関数
const setMapMovingClass = (isMoving: boolean) => {
	if (typeof document === 'undefined') return;
	document.documentElement.classList.toggle('is-map-moving', isMoving);
};

const releaseDemProtocol = () => {
	if (_webglProtocolRegistered) {
		webglProt.cancelAllRequests();
		webglProt.clearCache();
		terminateDemWorkerPool();
		maplibregl.removeProtocol(webglProt.protocolName);
		_webglProtocolRegistered = false;
	}
};

// cogプロトコルは必要時に動的に登録/解除
const cogProt = cogProtocol('cog');
let _cogProtocolRegistered = false;

const ensureCogProtocol = () => {
	if (!_cogProtocolRegistered) {
		maplibregl.addProtocol(cogProt.protocolName, cogProt.request);
		_cogProtocolRegistered = true;
	}
};

const releaseCogProtocol = () => {
	if (_cogProtocolRegistered) {
		cogProt.cancelAllRequests();
		terminateCogWorkerPool();
		maplibregl.removeProtocol(cogProt.protocolName);
		_cogProtocolRegistered = false;
	}
};

const geozarrProt = geozarrProtocol('geozarr');
let _geozarrProtocolRegistered = false;

const ensureGeoZarrProtocol = () => {
	if (!_geozarrProtocolRegistered) {
		maplibregl.addProtocol(geozarrProt.protocolName, geozarrProt.request);
		_geozarrProtocolRegistered = true;
	}
};

const releaseGeoZarrProtocol = () => {
	if (_geozarrProtocolRegistered) {
		geozarrProt.cancelAllRequests();
		maplibregl.removeProtocol(geozarrProt.protocolName);
		_geozarrProtocolRegistered = false;
	}
};

// NOTE: 停止しているプロトコル
// const terrainProt = terrainProtocol('terrain');
// maplibregl.addProtocol(terrainProt.protocolName, terrainProt.request);

// mbtilesプロトコルは必要時に動的に登録/解除
const mbtilesProt = mbtilesProtocol();
let _mbtilesProtocolRegistered = false;

const ensureMbtilesProtocol = () => {
	if (!_mbtilesProtocolRegistered) {
		maplibregl.addProtocol(mbtilesProt.protocolName, mbtilesProt.request);
		_mbtilesProtocolRegistered = true;
	}
};

const releaseMbtilesProtocol = () => {
	if (_mbtilesProtocolRegistered) {
		mbtilesProt.cancelAllRequests?.();
		maplibregl.removeProtocol(mbtilesProt.protocolName);
		_mbtilesProtocolRegistered = false;
	}
};

// geojsonプロトコルは必要時に動的に登録/解除
const geojsonProt = geojsonProtocol('geojson');
let _geojsonProtocolRegistered = false;

const ensureGeojsonProtocol = () => {
	if (!_geojsonProtocolRegistered) {
		maplibregl.addProtocol(geojsonProt.protocolName, geojsonProt.request);
		_geojsonProtocolRegistered = true;
	}
};

const releaseGeojsonProtocol = () => {
	if (_geojsonProtocolRegistered) {
		maplibregl.removeProtocol(geojsonProt.protocolName);
		terminateGeojsonWorker();
		_geojsonProtocolRegistered = false;
	}
};

// esri-featureプロトコルは必要時に動的に登録/解除
const esriFeatureProt = esriFeatureProtocol('esri-feature');
let _esriProtocolRegistered = false;

const ensureEsriProtocol = () => {
	if (!_esriProtocolRegistered) {
		maplibregl.addProtocol(esriFeatureProt.protocolName, esriFeatureProt.request);
		_esriProtocolRegistered = true;
	}
};

const releaseEsriProtocol = () => {
	if (_esriProtocolRegistered) {
		maplibregl.removeProtocol(esriFeatureProt.protocolName);
		terminateEsriFeatureWorker();
		_esriProtocolRegistered = false;
	}
};

const ogcFeatureProt = ogcFeatureProtocol('ogc-feature');
let _ogcFeatureProtocolRegistered = false;

const ensureOgcFeatureProtocol = () => {
	if (!_ogcFeatureProtocolRegistered) {
		maplibregl.addProtocol(ogcFeatureProt.protocolName, ogcFeatureProt.request);
		_ogcFeatureProtocolRegistered = true;
	}
};

const releaseOgcFeatureProtocol = () => {
	if (_ogcFeatureProtocolRegistered) {
		maplibregl.removeProtocol(ogcFeatureProt.protocolName);
		terminateOgcFeatureWorker();
		_ogcFeatureProtocolRegistered = false;
	}
};

const wfsFeatureProt = wfsFeatureProtocol('wfs-feature');
let _wfsFeatureProtocolRegistered = false;

const ensureWfsFeatureProtocol = () => {
	if (!_wfsFeatureProtocolRegistered) {
		maplibregl.addProtocol(wfsFeatureProt.protocolName, wfsFeatureProt.request);
		_wfsFeatureProtocolRegistered = true;
	}
};

const releaseWfsFeatureProtocol = () => {
	if (_wfsFeatureProtocolRegistered) {
		maplibregl.removeProtocol(wfsFeatureProt.protocolName);
		terminateWfsFeatureWorker();
		_wfsFeatureProtocolRegistered = false;
	}
};

// tile_indexプロトコルは必要時に動的に登録/解除
const tileIndexProt = tileIndexProtocol('tile_index');
let _tileIndexProtocolRegistered = false;

const ensureTileIndexProtocol = () => {
	if (!_tileIndexProtocolRegistered) {
		maplibregl.addProtocol(tileIndexProt.protocolName, tileIndexProt.request);
		_tileIndexProtocolRegistered = true;
	}
};

const releaseTileIndexProtocol = () => {
	if (_tileIndexProtocolRegistered) {
		maplibregl.removeProtocol(tileIndexProt.protocolName);
		terminateTileIndexWorker();
		_tileIndexProtocolRegistered = false;
	}
};

let regionalMeshProtocolRegistered = false;

const ensureRegionalMeshProtocol = () => {
	if (regionalMeshProtocolRegistered) return;
	maplibregl.addProtocol(regionalMeshProtocol.protocolName, regionalMeshProtocol.request);
	regionalMeshProtocolRegistered = true;
};

const releaseRegionalMeshProtocol = () => {
	if (!regionalMeshProtocolRegistered) return;
	maplibregl.removeProtocol(regionalMeshProtocol.protocolName);
	terminateRegionalMeshWorker();
	regionalMeshProtocolRegistered = false;
};

let h3ProtocolRegistered = false;

const ensureH3Protocol = () => {
	if (h3ProtocolRegistered) return;
	maplibregl.addProtocol(h3Protocol.protocolName, h3Protocol.request);
	h3ProtocolRegistered = true;
};

const releaseH3Protocol = () => {
	if (!h3ProtocolRegistered) return;
	maplibregl.removeProtocol(h3Protocol.protocolName);
	terminateH3Worker();
	h3ProtocolRegistered = false;
};

let s2ProtocolRegistered = false;

const ensureS2Protocol = () => {
	if (s2ProtocolRegistered) return;
	maplibregl.addProtocol(s2Protocol.protocolName, s2Protocol.request);
	s2ProtocolRegistered = true;
};

const releaseS2Protocol = () => {
	if (!s2ProtocolRegistered) return;
	maplibregl.removeProtocol(s2Protocol.protocolName);
	terminateS2Worker();
	s2ProtocolRegistered = false;
};

let planeGridProtocolRegistered = false;

const ensurePlaneGridProtocol = () => {
	if (planeGridProtocolRegistered) return;
	maplibregl.addProtocol(planeGridProtocol.protocolName, planeGridProtocol.request);
	planeGridProtocolRegistered = true;
};

const releasePlaneGridProtocol = () => {
	if (!planeGridProtocolRegistered) return;
	maplibregl.removeProtocol(planeGridProtocol.protocolName);
	terminatePlaneGridWorker();
	planeGridProtocolRegistered = false;
};

export const isLoadingEvent = writable<boolean>(true); // マップの読み込み状態を管理するストア

export const displayingArea = writable<string | null>(null); // 現在のエリア名を管理するストア

/**  3D地形 */
export const isTerrain3d = writable<boolean>(false); // 3D地形の表示状態を管理するストア

/** グローブ表示 */
export const isGlobe = writable<boolean>(true); // グローブ表示の状態を管理するストア

// prefecture, municipalities
const updateSisplayingArea = async (
	lng: number,
	lat: number,
	zoom: number,
	map: maplibregl.Map
) => {
	const layerName = 'municipalities'; // ズームレベルが8未満の場合は8にする

	console.log(layerName);
	if (zoom <= 9) {
		return;
	}
	const features = map.queryRenderedFeatures([lng, lat], {
		layers: [layerName]
	});

	console.log(features);

	if (features.length > 0) {
		const feature = features[0] as MapGeoJSONFeature;

		console.log('Displaying area feature:', feature.properties);

		let name;

		if (zoom + 1.5 >= 8) {
			name = feature.properties['N03_001'] + feature.properties['N03_004']; // 都道府県名
		} else {
			name = feature.properties['N03_001']; // 都道府県名
		}

		displayingArea.set(name);
	}
};
export interface MapState {
	bbox: [number, number, number, number];
	zoom: number;
	center: [number, number];
	pitch: number;
	bearing: number;
}

const createMapStore = () => {
	let lockOnMarker: Marker | null = null;
	let map: maplibregl.Map | null = null;
	let deckOverlay: MapboxOverlay | null = null;
	let isDeckOverlayAdded = false;
	let mapCleanups: (() => void)[] = [];
	const tiles3dRuntime = createLazyMapLayer<AnyTiles3DEntry, Tiles3DLayerManager>({
		id: TILES_3D_LAYER_ID,
		getMap: () => map && isMapValid(map) ? map : null,
		load: async () =>
			new (await import('$routes/map/utils/tiles3d/layer-manager')).Tiles3DLayerManager(),
		update: (manager, entries) => manager.setEntries(entries),
		beforeId: map =>
			map.getLayer('deck-reference-layer')
				? 'deck-reference-layer'
				: getModelOverlayBeforeId(map.getStyle().layers)
	});
	const pointCloudRuntime = createLazyMapLayer<PointCloudEntry, PointCloudLayerManager>({
		id: POINT_CLOUD_LAYER_ID,
		getMap: () => map && isMapValid(map) ? map : null,
		load: async () =>
			new (await import('$routes/map/utils/pointcloud/layer-manager'))
				.PointCloudLayerManager(),
		update: (manager, entries) => manager.setEntries(entries),
		beforeId: map =>
			map.getLayer('deck-reference-layer')
				? 'deck-reference-layer'
				: getModelOverlayBeforeId(map.getStyle().layers)
	});
	const voxelRuntime = createLazyMapLayer<VoxelSpec, GeoZarrVoxelLayerManager>({
		id: GEOZARR_VOXEL_LAYER_ID,
		getMap: () => map && isMapValid(map) ? map : null,
		load: async () =>
			new (await import('$routes/map/utils/voxel/layer-manager')).GeoZarrVoxelLayerManager(),
		update: (manager, specs) => manager.setSpecs(specs),
		beforeId: map => getModelOverlayBeforeId(map.getStyle().layers)
	});
	let deckUpdateId = 0;
	const threeUpdateIds = { main: 0, preview: 0 };
	let voxelSpecs: VoxelSpec[] = [];

	const { subscribe, set } = writable<maplibregl.Map | null>(null);

	const state = writable<MapState>({
		bbox: [0, 0, 0, 0],
		zoom: 0,
		center: [0, 0],
		pitch: 0,
		bearing: 0
	});

	// maplibre-glのイベントを管理するストア
	const clickEvent = writable<MapMouseEvent | null>(null);
	const contextMenuEvent = writable<MapMouseEvent | null>(null);
	const mouseoverEvent = writable<MapMouseEvent | null>(null);
	const mouseoutEvent = writable<MapMouseEvent | null>(null);
	const mousemoveEvent = writable<MapMouseEvent | null>(null);
	const mousedownEvent = writable<MapMouseEvent | null>(null);
	const mouseupEvent = writable<MapMouseEvent | null>(null);
	const rotateEvent = writable<number | null>(null);
	const zoomEvent = writable<number | null>(null);
	const setStyleEvent = writable<StyleSpecification | null>(null);
	const isStyleLoadEvent = writable<maplibregl.Map | null>(null);
	const onStyleDataEvent = writable<MapLibreEvent | null>(null);
	const moveStartEvent = writable<MapLibreEvent | null>(null);
	const moveEndEvent = writable<MapLibreEvent | null>(null);
	const resizeEvent = writable<MapLibreEvent | null>(null);
	const initEvent = writable<maplibregl.Map | null>(null);
	const onLoadEvent = writable<MapLibreEvent | null>(null);
	const onTerrainEvent = writable<MapLibreEvent | null>(null);

	const ensureDeckMapCompatibility = (_map: maplibregl.Map) => {
		const deckCompatibleMap = _map as maplibregl.Map & {
			transform?: unknown;
			painter?: {
				transform?: unknown;
			};
		};

		if (deckCompatibleMap.transform || !deckCompatibleMap.painter?.transform) return;

		try {
			Object.defineProperty(deckCompatibleMap, 'transform', {
				configurable: true,
				enumerable: false,
				get: () => deckCompatibleMap.painter?.transform
			});
		} catch {
			deckCompatibleMap.transform = deckCompatibleMap.painter.transform;
		}
	};

	const init = async (mapContainer: HTMLElement) => {
		if (map) remove();
		const mapPosition = getMapParams();

		scheduleHighlightAnimationWarmup();
		// アイコン生成側も準備完了を待つため、地図の初期化とは並行してよい。
		void warmupGeneratedPoiIconWorker().catch((error) => {
			console.error('Failed to warm up generated POI icon worker:', error);
		});
		deckOverlay = null;
		isDeckOverlayAdded = false;

		map = new maplibregl.Map(createMapOptions(mapContainer, mapPosition));
		const initializedMap = map;
		configureInertialScrollZoom(map);

		if (get(isDebugMode)) {
			// map.showTileBoundaries = true; // タイルの境界を表示
			// データ読み込みイベントを監視
			map.on('data', () => {
				// resourceTimingプロパティにタイミング情報が含まれる
			});
		}

		if (!map) return;
		ensureDeckMapCompatibility(map);

		map.setMissingStyleImageResolver(async (id) => {
			if (map !== initializedMap || !isMapValid(initializedMap)) return;
			if (!map) return;

			if (id === 'poi_top') {
				if (map.hasImage('poi_top')) return;
				const response = await fetchWithDevProxy(poiTopIcon);
				if (!response.ok) {
					throw new Error(`Failed to fetch image: ${response.statusText}`);
				}
				const image = await createImageBitmap(await response.blob());
				try {
					if (map !== initializedMap || !isMapValid(initializedMap)) return;
					if (!initializedMap.hasImage('poi_top')) {
						initializedMap.addImage('poi_top', image);
					}
				} finally {
					image.close();
				}
				return;
			}

			if (id === 'marker_png') {
				if (map.hasImage('marker_png')) return;
				const response = await fetchWithDevProxy(markerPngIcon);
				if (!response.ok) {
					throw new Error(`Failed to fetch image: ${response.statusText}`);
				}
				const image = await createImageBitmap(await response.blob());
				try {
					if (map !== initializedMap || !isMapValid(initializedMap)) return;
					if (!initializedMap.hasImage('marker_png')) {
						initializedMap.addImage('marker_png', image);
					}
				} finally {
					image.close();
				}
				return;
			}

			if (isGeneratedPoiIconId(id)) {
				await resolveMissingStyleImage(id, map);
			}

			// NOTE: ハイライトパターン作成は停止
			// else if (isHighlightFillPatternId(id) || isHighlightLinePatternId(id)) {
			// 	// ハイライトパターンの画像を動的に生成して追加
			// 	if (map.hasImage(id)) return;
			// 	const image = createHighlightFillPatternImage(id);
			// 	if (!image || !map || map.hasImage(id)) return;
			// 	map.addImage(id, image);
			// }
		});

		// マップに追加

		map.on('style.load', () => {
			if (!map) return;

			ensureHighlightAnimationImages(map);
			ensureTiles3DLayer();
			ensurePointCloudLayer();
			ensureVoxelLayer();
			isStyleLoadEvent.set(map);
		});

		map.on('terrain', (e: MapLibreEvent) => {
			onTerrainEvent.set(e);
		});

		map.on('styledata', (e) => {
			if (!map) return;

			state.set({
				bbox: getMapBounds(),
				zoom: map.getZoom(),
				center: [map.getCenter().lng, map.getCenter().lat],
				pitch: map.getPitch(),
				bearing: map.getBearing()
			});
			onStyleDataEvent.set(e);
		});

		map.on('load', (e: MapLibreEvent) => {
			onLoadEvent.set(e);
		});

		// Ctrl or Shift+左クリックドラッグで回転・ピッチを操作
		let isCtrlDragging = false;
		let lastMouseX = 0;
		let lastMouseY = 0;

		const handleMouseDown = (e: MouseEvent) => {
			if ((e.ctrlKey && e.button === 0) || (e.shiftKey && e.button === 0) || e.button === 1) {
				isCtrlDragging = true;
				lastMouseX = e.clientX;
				lastMouseY = e.clientY;
				e.preventDefault();
			}
		};

		const handleMouseMove = (e: MouseEvent) => {
			if (!isCtrlDragging || !map) return;

			const deltaX = e.clientX - lastMouseX;
			const deltaY = e.clientY - lastMouseY;

			// 水平方向の移動で回転（bearing）を変更
			const currentBearing = map.getBearing();
			map.setBearing(currentBearing + deltaX * DRAG_ROTATE_DEGREES_PER_PIXEL);

			// 垂直方向の移動でピッチを変更
			const currentPitch = map.getPitch();
			const newPitch = Math.max(
				0,
				Math.min(85, currentPitch - deltaY * DRAG_PITCH_DEGREES_PER_PIXEL)
			);
			map.setPitch(newPitch);

			lastMouseX = e.clientX;
			lastMouseY = e.clientY;
		};

		const handleMouseUp = () => {
			isCtrlDragging = false;
		};

		if (!checkMobile()) {
			const canvas = map.getCanvas();
			canvas.addEventListener('mousedown', handleMouseDown);
			window.addEventListener('mousemove', handleMouseMove);
			window.addEventListener('mouseup', handleMouseUp);
			mapCleanups.push(() => {
				canvas.removeEventListener('mousedown', handleMouseDown);
				window.removeEventListener('mousemove', handleMouseMove);
				window.removeEventListener('mouseup', handleMouseUp);
			});
		}

		// より詳細なエラー情報を取得
		map.on('error', (e) => {
			if (import.meta.env.PROD) return;
			console.error('Map error details:', e);
			console.error('Error source:', e.error);
			if ('stack' in e.error) {
				console.error('Error stack:', e.error.stack);
			}
		});

		map.on('click', (e: MapMouseEvent) => {
			if (e.originalEvent.shiftKey || e.originalEvent.ctrlKey) {
				console.log('クリックイベント無視: 回転・ピッチ操作中');
				// Shift/Ctrlキーが押されている場合は回転・ピッチ操作なのでクリックイベントを無視
				return;
			}

			// DOM要素をチェック
			const target = e.originalEvent.target as HTMLElement;
			if (target.classList.contains('maplibregl-canvas')) {
				// 地図本体がクリックされた時の処理
				clickEvent.set(e);
			}
		});

		// TODO: スマホ対応 タップとタップムーブの判定
		// map.on('touchend', (e: MapMouseEvent) => {
		// 	if (checkPc()) {
		// 		return;
		// 	}

		// 	const target = e.originalEvent.target as HTMLElement;
		// 	if (target.classList.contains('maplibregl-canvas')) {
		// 		// 地図本体がクリックされた時の処理
		// 		clickEvent.set(e);
		// 	}
		// });

		map.on('contextmenu', (e: MapMouseEvent) => {
			if (e.originalEvent.shiftKey || e.originalEvent.ctrlKey || checkMobile()) {
				// Shift/Ctrlキーが押されている場合は回転・ピッチ操作なのでクリックイベントを無視
				return;
			}

			contextMenuEvent.set(e);
		});

		map.on('resize', (e) => {
			syncDeckOverlaySize();
			resizeEvent.set(e);
		});
		map.on('data', () => {
			// your code here
			isLoadingEvent.set(true);
			(window as any).__morivis_map_idle = false;
			// console.log(e);
		});
		map.on('idle', () => {
			// your code here
			isLoadingEvent.set(false);
			(window as any).__morivis_map_idle = true;
			// console.log(e);
		});
		map.on('rotate', () => {
			if (!map) return;
			const bearing = map.getBearing();
			rotateEvent.set(bearing);
		});

		// 地図上でマウスが移動した時のイベント
		map.on('mousemove', (e: MapMouseEvent) => {
			mousemoveEvent.set(e);
		});

		// 地図上でマウスクリックを押した時のイベント
		map.on('mousedown', (e: MapMouseEvent) => {
			mousedownEvent.set(e);
		});

		// 地図上でマウスクリックを離した時のイベント
		map.on('mouseup', (e: MapMouseEvent) => {
			handleMouseUp();
			mouseupEvent.set(e);
		});

		// 地図にマウスが乗った時のイベント
		map.on('mouseover', (e: MapMouseEvent) => {
			mouseoverEvent.set(e);
		});

		// 地図からマウスが離れた時のイベント
		map.on('mouseout', (e: MapMouseEvent) => {
			mouseoutEvent.set(e);
		});

		const debounceMapMoveEnd = debounce((e: MapLibreEvent) => {
			setMapMovingClass(false);
			if (!map) return;
			const url = window.location.href;
			let origin = window.location.origin;

			if (import.meta.env.PROD) {
				origin += '/morivis';
			}

			const zoom = map.getZoom();
			// 地図の中心座標を取得
			const center = map.getCenter();
			// 地図のピッチとベアリングを取得
			const bearing = map.getBearing();
			const pitch = map.getPitch();

			// updateSisplayingArea(center.lng, center.lat, zoom, map);

			// mapページのときに有効
			if (url.startsWith(`${origin}/map`)) {
				setMapParams({
					center: [center.lng, center.lat],
					zoom,
					pitch,
					bearing
				});
			}
			state.set({
				bbox: getMapBounds(),
				zoom: map.getZoom(),
				center: [map.getCenter().lng, map.getCenter().lat],
				pitch: map.getPitch(),
				bearing: map.getBearing()
			});

			moveEndEvent.set(e);

			if (!import.meta.env.PROD) {
				console.log('debug:Map moved: ', getMapBounds());
			}

			const zoomLevel = map.getZoom();

			// TODO: 投影法の切り替え対応
			// map.once('idle', () => {
			// 	if (!map || !isMapValid(map)) return;
			// 	map.setProjection({
			// 		type: checkPc() && zoomLevel && zoomLevel < 9 ? 'globe' : 'mercator'
			// 	});
			// });
		}, 100);

		map.on('movestart', (e) => {
			setMapMovingClass(true);
			moveStartEvent.set(e);
		});
		map.on('moveend', debounceMapMoveEnd);
		mapCleanups.push(() => debounceMapMoveEnd.cancel());

		map.on('zoom', () => {
			if (!map) return;
			const zoom = map.getZoom();
			zoomEvent.set(zoom);
		});

		initEvent.set(map);
	};

	// マップの初期化判定
	const isMapValid = (_map: any): boolean => {
		return (
			_map
			&& typeof _map === 'object'
			&& typeof _map.getLayer === 'function'
			&& typeof _map.setLayoutProperty === 'function'
			&& !_map._removed
		); // マップが削除されていないかチェック
	};

	const getDeckOverlaySize = () => {
		if (!map) {
			return {
				width: 1,
				height: 1
			};
		}
		const canvas = map.getCanvas();
		const container = map.getContainer();
		return {
			width: Math.max(1, canvas.clientWidth || container.clientWidth || canvas.width || 1),
			height: Math.max(1, canvas.clientHeight || container.clientHeight || canvas.height || 1)
		};
	};

	const setDeckOverlaySizedProps = (
		overlay: MapboxOverlay,
		props: {
			width: number;
			height: number;
			layers?: LayersList;
		}
	) => {
		(
			overlay as unknown as {
				setProps: (props: { width: number; height: number; layers?: LayersList; }) => void;
			}
		).setProps(props);
	};

	const syncDeckOverlaySize = () => {
		if (!deckOverlay) return;
		setDeckOverlaySizedProps(deckOverlay, getDeckOverlaySize());
	};

	// Method for setting map style
	const setStyle = (style: StyleSpecification, nextVoxelSpecs: VoxelSpec[] = []) => {
		if (!map || !isMapValid(map)) return;
		setStyleEvent.set(style);
		voxelSpecs = nextVoxelSpecs;
		void voxelRuntime.set(voxelSpecs).catch(reportRuntimeError);
		map.setStyle(style, {
			// preserveDrawingBuffer: true, // スタイル変更後も描画バッファを保持
			transformStyle: preserveDrawStyle
		});
		ensureTiles3DLayer();
		ensurePointCloudLayer();
		ensureVoxelLayer();
		// custom layerはstyleの差分更新でも残るため、ガイド追加・削除後の順序を合わせる。
		if (map.getLayer('3d-model-layer')) {
			map.moveLayer('3d-model-layer', getModelOverlayBeforeId(map.getStyle().layers));
		}
	};

	// deck.gl レイヤーを設定
	const setDeckOverlay = async (layers: LayersList) => {
		const updateId = ++deckUpdateId;
		const targetMap = map;
		if (!map || !isMapValid(map)) return;

		if (layers.length === 0) {
			if (deckOverlay) {
				if (isDeckOverlayAdded) {
					map.removeControl(deckOverlay as maplibregl.IControl);
					isDeckOverlayAdded = false;
				}
				deckOverlay.finalize();
				deckOverlay = null;
			}
			currentDeckVectorEntries.clear();
			return;
		}

		const { MapboxOverlay } = await deckRuntime.load();
		if (updateId !== deckUpdateId || map !== targetMap) return;
		if (!deckOverlay) {
			const { width, height } = getDeckOverlaySize();
			deckOverlay = new MapboxOverlay(
				{
					id: 'deckgl-overlay',
					interleaved: true,
					layers: [],
					width,
					height
				} as unknown as ConstructorParameters<typeof MapboxOverlay>[0]
			);
		}

		if (!isDeckOverlayAdded) {
			map.addControl(deckOverlay as maplibregl.IControl);
			isDeckOverlayAdded = true;
			syncDeckOverlaySize();
		}

		const { width, height } = getDeckOverlaySize();
		setDeckOverlaySizedProps(deckOverlay, {
			layers,
			width,
			height
		});
	};

	// Three.js レイヤーを必要時に追加
	const ensureThreeLayer = () => {
		const threeJsManager = getThreeJsManager();
		if (!threeJsManager) return;
		if (!map || !isMapValid(map)) return;
		const layerId = '3d-model-layer';
		if (map.getLayer(layerId)) {
			map.moveLayer(layerId, getModelOverlayBeforeId(map.getStyle().layers));
			return;
		}
		const layer = threeJsManager.createLayer();
		map.addLayer(layer, getModelOverlayBeforeId(map.getStyle().layers));
		syncThreeGroupVisibility();
	};

	const releaseThreeLayer = () => {
		const layerId = '3d-model-layer';
		if (map && isMapValid(map) && map.getLayer(layerId)) {
			map.removeLayer(layerId);
		}
		getThreeJsManager()?.dispose();
		currentThreeModelIds = new Set();
	};

	// 現在のエントリIDを追跡
	let currentThreeModelIds: Set<string> = new Set();
	let currentTiles3dEntries = new Map<string, AnyTiles3DEntry>();
	let currentPointCloudEntries = new Map<string, PointCloudEntry>();
	let currentDeckVectorEntries = new Map<string, DeckVectorEntry>();

	const ensureTiles3DLayer = tiles3dRuntime.ensure;
	const ensurePointCloudLayer = pointCloudRuntime.ensure;
	const ensureVoxelLayer = voxelRuntime.ensure;

	const setTiles3DStyleEntries = async (entries: AnyTiles3DEntry[]) => {
		currentTiles3dEntries = new Map(entries.map(entry => [entry.id, entry]));
		try {
			await tiles3dRuntime.set(entries);
		} catch (error) {
			reportRuntimeError(error);
		}
	};
	const refreshTiles3D = () => setTiles3DStyleEntries(Array.from(currentTiles3dEntries.values()));

	const setPointCloudStyleEntries = async (entries: PointCloudEntry[]) => {
		currentPointCloudEntries = new Map(entries.map(entry => [entry.id, entry]));
		try {
			await pointCloudRuntime.set(entries);
		} catch (error) {
			reportRuntimeError(error);
		}
	};
	const refreshPointClouds = () =>
		setPointCloudStyleEntries(Array.from(currentPointCloudEntries.values()));

	const syncDeckOverlay = async (deckVectorEntries: DeckVectorEntry[] = []) => {
		currentDeckVectorEntries = new Map(deckVectorEntries.map((entry) => [entry.id, entry]));
		const updateId = ++deckUpdateId;
		const targetMap = map;
		if (!deckVectorEntries.length) {
			await setDeckOverlay([]);
			return;
		}
		const { createDeckOverlay } = await deckRuntime.load();
		if (updateId !== deckUpdateId || map !== targetMap) return;
		const layers = await createDeckOverlay(deckVectorEntries);
		if (updateId !== deckUpdateId || map !== targetMap) return;
		await setDeckOverlay(layers);
	};

	const refreshCurrentDeckOverlay = async () => {
		await syncDeckOverlay(Array.from(currentDeckVectorEntries.values()));
		if (map && isMapValid(map)) map.triggerRepaint();
	};

	const applyTemporalModelMeshTimeStep = async (
		entry: MeshEntry<MeshStyle>,
		timeIndex: number
	): Promise<boolean> => {
		const cacheEntry = NetCDFDataCache.get(entry.id);
		if (!cacheEntry?.meshConfig) return false;

		const stepData = NetCDFDataCache.getTimeStepData(entry.id, timeIndex);
		if (!stepData) return false;

		const { sampleRasterMeshHeights } = await import('$routes/map/utils/formats/geotiff/mesh');
		const meshHeightSampling = sampleRasterMeshHeights({
			band: stepData.data,
			width: stepData.width,
			height: stepData.height,
			nodata: stepData.nodata,
			bounds: entry.metaData.bounds,
			baseValue: cacheEntry.meshConfig.baseValue,
			heightScale: cacheEntry.meshConfig.heightScale,
			maxGridSize: cacheEntry.meshConfig.maxGridSize
		});

		const signedHeights = new Float32Array(meshHeightSampling.heights.length);
		for (let i = 0; i < meshHeightSampling.heights.length; i++) {
			signedHeights[i] = -meshHeightSampling.heights[i];
		}

		return getThreeJsManager()?.updateModelMeshHeights(
			entry.id,
			signedHeights,
			meshHeightSampling.normalizedHeights
		) ?? false;
	};

	// Three.js モデルを設定（差分更新）
	const setThreeLayer = async (
		newEntries: ThreeModelEntry[],
		_type: 'main' | 'preview' = 'main'
	): Promise<void> => {
		const updateId = ++threeUpdateIds[_type];
		const targetMap = map;
		const isCurrent = () => map === targetMap && updateId === threeUpdateIds[_type];
		if (!targetMap) return;
		if (!newEntries.length && !getThreeJsManager()) return;
		let threeJsManager;
		try {
			threeJsManager = getThreeJsManager() ?? await loadThreeJsManager();
		} catch (error) {
			reportRuntimeError(error);
			throw error;
		}
		if (!isCurrent()) return;
		if (_type === 'preview') {
			if (newEntries.length > 0) {
				ensureThreeLayer();
				await threeJsManager.addModel(newEntries[0], 'preview');
			} else {
				threeJsManager.clearPreview();
			}
			return;
		}

		const newIds = new Set(newEntries.map((e) => e.id));
		const currentIds = currentThreeModelIds;

		// 削除: 現在あるが新しいリストにないもの
		for (const id of currentIds) {
			if (!newIds.has(id)) {
				threeJsManager.removeModel(id);
			}
		}

		// 追加: 新しいリストにあるが現在ないもの
		const entriesToAdd = newEntries.filter((e) => !currentIds.has(e.id));
		if (entriesToAdd.length > 0) {
			ensureThreeLayer();
		}
		for (const entry of entriesToAdd) {
			await threeJsManager.addModel(entry);
			if (!isCurrent()) return;
			const currentIndex = entry.state?.dimension?.currentIndex;
			if (entry.style.type === 'mesh' && currentIndex != null && currentIndex > 0) {
				await applyTemporalModelMeshTimeStep(entry as MeshEntry<MeshStyle>, currentIndex);
			}
		}

		// 更新: 両方にあるもの（opacity, visible, wireframe, transform の変更）
		for (const entry of newEntries) {
			if (currentIds.has(entry.id)) {
				threeJsManager.setModelVisibility(entry.id, entry.style.visible ?? true);
				threeJsManager.setModelOpacity(entry.id, entry.style.opacity);
				if (entry.style.type === 'mesh') {
					threeJsManager.setModelWireframe(entry.id, entry.style.wireframe);
				}
				threeJsManager.setModelTransform(entry.id, entry.style);
			}
		}

		// 現在のIDを更新
		threeJsManager.updateTransform(newEntries);
		currentThreeModelIds = newIds;

		if (_type === 'main') {
			threeJsManager.clearPreview();
		}

		if (threeJsManager.modelIds.length === 0) {
			releaseThreeLayer();
		}
	};

	const setTemporalModelTimeStep = async (
		entry: MeshEntry<MeshStyle>,
		timeIndex: number
	): Promise<void> => {
		const dimension = entry.properties?.temporal?.dimension;
		if (!dimension) return;
		if (timeIndex < 0 || timeIndex >= dimension.values.length) return;

		entry.state = {
			...entry.state,
			dimension: {
				currentIndex: timeIndex
			}
		};

		if (currentThreeModelIds.has(entry.id)) {
			if (entry.properties?.nodeTransforms) await getThreeJsManager()?.setModelStyle(entry);
			else await applyTemporalModelMeshTimeStep(entry, timeIndex);
		}

		if (map && isMapValid(map)) {
			map.triggerRepaint();
		}
	};

	const setPmxMorphState = (entry: MeshEntry<MeshStyle>) => {
		getThreeJsManager()?.setPmxMorphState(entry);
		if (map && isMapValid(map)) map.triggerRepaint();
	};

	const setModelAnimationState = (entry: MeshEntry<MeshStyle>) => {
		getThreeJsManager()?.setModelAnimationState(entry);
		if (map && isMapValid(map)) {
			map.triggerRepaint();
		}
	};

	const setModelStyle = (entry: ThreeModelEntry) => {
		void getThreeJsManager()?.setModelStyle(entry);
		if (map && isMapValid(map)) {
			map.triggerRepaint();
		}
	};

	const loadIfcPartColorAttributes = async (entry: MeshEntry<MeshStyle>) => {
		const attributeCount = await (await loadThreeJsManager()).loadIfcPartColorAttributes(entry);
		setModelStyle(entry);
		return attributeCount;
	};

	const exportModelAsGlb = async (entry: MeshEntry<MeshStyle>) => {
		if (entry.metaData.isUserUploaded !== true) {
			throw new Error('アップロードした3Dモデルのみエクスポートできます');
		}

		const sourceFileName = entry.format.sourceFileName?.toLowerCase();
		if (sourceFileName?.endsWith('.glb') && entry.format.url.startsWith('blob:')) {
			downloadBlobUrlAsGlb(entry.format.url, buildGlbExportFilename(entry.metaData.name));
			return;
		}

		const glb = await (await loadThreeJsManager()).exportModelAsGlb(entry.id);
		downloadArrayBufferAsGlb(glb, buildGlbExportFilename(entry.metaData.name));
	};

	const setDeckModelStyleEntries = async (
		deckVectorEntries: DeckVectorEntry[] = []
	) => {
		try {
			await syncDeckOverlay(deckVectorEntries);
		} catch (error) {
			reportRuntimeError(error);
		}
	};

	const setDeckModelVisibility = async (entryId: string, visible: boolean) => {
		const tilesEntry = currentTiles3dEntries.get(entryId);
		if (tilesEntry) {
			tilesEntry.style.visible = visible;
			refreshTiles3D();
			return;
		}

		const pointCloudEntry = currentPointCloudEntries.get(entryId);
		if (pointCloudEntry) {
			pointCloudEntry.style.visible = visible;
			await refreshPointClouds();
			return;
		}

		const deckVectorEntry = currentDeckVectorEntries.get(entryId);
		if (!deckVectorEntry) return;
		deckVectorEntry.style.visible = visible;
		await refreshCurrentDeckOverlay();
	};

	const setDeckModelOpacity = async (entryId: string, opacity: Opacity) => {
		const tilesEntry = currentTiles3dEntries.get(entryId);
		if (tilesEntry) {
			tilesEntry.style.opacity = opacity;
			refreshTiles3D();
			return;
		}

		const pointCloudEntry = currentPointCloudEntries.get(entryId);
		if (pointCloudEntry) {
			pointCloudEntry.style.opacity = opacity;
			await refreshPointClouds();
			return;
		}

		const deckVectorEntry = currentDeckVectorEntries.get(entryId);
		if (!deckVectorEntry) return;
		deckVectorEntry.style.opacity = opacity;
		await refreshCurrentDeckOverlay();
	};

	const setDeckPointCloudPointSize = async (entryId: string, pointSize: number) => {
		const tilesEntry = currentTiles3dEntries.get(entryId);
		if (tilesEntry && tilesEntry.style.type === 'point-cloud') {
			tilesEntry.style.pointSize = pointSize;
			refreshTiles3D();
			return;
		}

		const pointCloudEntry = currentPointCloudEntries.get(entryId);
		if (!pointCloudEntry) return;
		pointCloudEntry.style.pointSize = pointSize;
		await refreshPointClouds();
	};

	const setDeckTiles3DMeshStyle = async (entry: Tiles3DMeshStyleEntry) => {
		currentTiles3dEntries.set(entry.id, entry);
		refreshTiles3D();
	};

	const setDeckVectorColor = async (entryId: string, color: string, colorProperty?: string) => {
		const deckVectorEntry = currentDeckVectorEntries.get(entryId);
		if (!deckVectorEntry) return;
		deckVectorEntry.style.color = color;
		deckVectorEntry.style.colorProperty = colorProperty;
		await refreshCurrentDeckOverlay();
	};

	const setFilter = (layerId: string, filter: FilterSpecification | null) => {
		if (!map || !isMapValid(map)) return;
		const layer = map.getLayer(layerId);
		if (layer) {
			map.setFilter(layerId, filter);
		} else {
			console.warn(`Layer with ID ${layerId} does not exist.`);
		}
	};

	const clearHighlightLayers = () => {
		if (!map || !isMapValid(map)) return;
		const currentMap = map;

		const style = currentMap.getStyle();
		const highlightLayerIds = style.layers
			.filter((layer) => isHighlightLayerId(layer.id))
			.map((layer) => layer.id);

		highlightLayerIds.forEach((layerId) => {
			if (!currentMap.getLayer(layerId)) return;
			currentMap.removeLayer(layerId);
		});
	};

	const setHighlightLayers = (layers: StyleSpecification['layers']) => {
		if (!map || !isMapValid(map)) return;
		const currentMap = map;
		const currentSelection = get(selectedHighlightData);

		clearHighlightLayers();
		ensureHighlightAnimationImages(currentMap);
		layers.forEach((layer) => {
			if (currentMap.getLayer(layer.id)) return;
			if (
				'source' in layer
				&& typeof layer.source === 'string'
				&& !currentMap.getSource(layer.source)
			) {
				console.warn(
					`Skip highlight layer ${layer.id}: source "${layer.source}" not found.`
				);
				return;
			}
			currentMap.addLayer(layer);
		});

		HighlightLayerRegistry.getFilterUpdates(currentSelection).forEach(({ layerId, filter }) => {
			if (!currentMap.getLayer(layerId)) return;
			currentMap.setFilter(layerId, filter);
		});
		HighlightLayerRegistry.syncPatternAnimation(currentMap, currentSelection);
	};

	const syncPatternAnimation = () => {
		if (!map || !isMapValid(map)) return;
		HighlightLayerRegistry.syncPatternAnimation(map, get(selectedHighlightData));
	};

	// クリックマーカーを追加するメソッド
	const addLockonMarker = (element: HTMLElement, lngLat: LngLat) => {
		if (!map || !isMapValid(map)) return;
		lockOnMarker = new maplibregl.Marker({ element }).setLngLat(lngLat).addTo(map);
	};

	// 森林文化アカデミーへジャンプするメソッド
	const jumpToFac = () => {
		if (!map || !isMapValid(map)) return;
		// const bounds = [136.91278, 35.543576, 136.92986, 35.556704] as LngLatBoundsLike;
		const bounds = [136.91917, 35.54692, 136.926817, 35.555122] as LngLatBoundsLike;
		map.fitBounds(bounds, {
			padding: 20,
			bearing: map.getBearing(),
			duration: 1000,
			animate: true
		});
	};

	const getMapContainer = async () => {
		if (!map || !isMapValid(map)) return;
		const canvas = map.getCanvasContainer();
		const witdh = canvas.clientWidth;
		const height = canvas.clientHeight;

		return {
			canvas,
			witdh,
			height
		};
	};

	// クリックマーカーを削除するメソッド
	const removeLockonMarker = () => {
		if (!map || !isMapValid(map)) return;
		if (!lockOnMarker) return;
		lockOnMarker.remove();
	};

	// 地形をリロードするメソッド
	// https://github.com/maplibre/maplibre-gl-js/issues/3001
	let terrainReloadTimer: ReturnType<typeof setTimeout> | null = null;

	const terrainReload = () => {
		if (!map || !isMapValid(map)) return;
		if (!map.getTerrain()) return;

		// 既存のタイマーをクリア
		if (terrainReloadTimer) {
			clearTimeout(terrainReloadTimer);
		}

		terrainReloadTimer = setTimeout(() => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const terrain = map?.terrain as any;
			if (terrain?.sourceCache?.sourceCache) {
				terrain.sourceCache.sourceCache.reload();
			}
			terrainReloadTimer = null;
		}, 200);
	};

	// 3D地形の表示・非表示を切り替えるメソッド
	const toggleTerrain = (is3d: boolean) => {
		if (!map || !isMapValid(map)) return;

		try {
			if (is3d) {
				if (map.getSource('terrain')) {
					map.setTerrain({
						source: 'terrain',
						exaggeration: 1.0
					});
					set3dParams('1');
					// map.easeTo({ pitch: 60 });
				}
			} else {
				if (map.getTerrain()) {
					map.setTerrain(null);
				}
				set3dParams('0');
				// map.easeTo({ pitch: 0 });
			}
		} catch (error) {
			console.error('Terrain control error:', error);
		}
	};

	const queryRenderedFeatures = (
		geometryOrOptions?: PointLike | [PointLike, PointLike] | QueryRenderedFeaturesOptions,
		options?: QueryRenderedFeaturesOptions
	): MapGeoJSONFeature[] => {
		if (!map) {
			return [];
		}

		return map.queryRenderedFeatures(geometryOrOptions, options);
	};

	const panTo = (
		lngLat:
			| [number, number]
			| {
				lng: number;
				lat: number;
			},
		option?: EaseToOptions
	) => {
		if (!map || !isMapValid(map)) return;
		map.panTo(lngLat, option);
	};

	const panToPoi = (
		lngLat:
			| [number, number]
			| {
				lng: number;
				lat: number;
			}
	) => {
		if (!map || !isMapValid(map)) return;

		if (checkPc()) {
			// TODO
			// github.com/maplibre/maplibre-gl-js/issues/4891
			map.panTo(lngLat, {
				duration: 300
			});
		}

		if (checkMobile()) {
			const container = map.getContainer();
			const containerHeight = container.clientHeight;

			// シンプルに固定オフセットを使用
			const offsetY = containerHeight / 4;

			map.panTo(lngLat, {
				offset: [0, -offsetY],
				duration: 300
			});
		}
	};

	const easeTo = (options: EaseToOptions) => {
		if (!map || !isMapValid(map)) return;
		map.easeTo(options);
	};

	const focusLayer = async (_entry: MorivisLayerEntry) => {
		if (!map || !isMapValid(map)) return;

		const targetMap = map;
		const modelCamera = _entry.type === 'model'
			? (await import('$routes/map/utils/map/focus-model')).getModelFocusCamera(
				_entry,
				targetMap
			)
			: null;
		if (map !== targetMap) return;
		if (modelCamera) {
			map.flyTo({ ...modelCamera, duration: 1000, easing: MAP_EASING });
			return;
		}

		// 現在の中心とターゲットの距離に応じてdurationを調整
		const currentCenter = map.getCenter();
		const bounds = _entry.metaData.bounds;
		const singlePointFocus = getSinglePointFocus(_entry);
		const targetLng = _entry.metaData.center
			? _entry.metaData.center[0]
			: (bounds[0] + bounds[2]) / 2;
		const targetLat = _entry.metaData.center
			? _entry.metaData.center[1]
			: (bounds[1] + bounds[3]) / 2;
		const dLng = currentCenter.lng - targetLng;
		const dLat = currentCenter.lat - targetLat;
		const dist = Math.sqrt(dLng * dLng + dLat * dLat);

		// 現在のビューポートとターゲットbboxのスケール差
		const currentBounds = map.getBounds();
		const currentW = currentBounds.getEast() - currentBounds.getWest();
		const currentH = currentBounds.getNorth() - currentBounds.getSouth();
		const currentArea = currentW * currentH;
		const targetW = bounds[2] - bounds[0];
		const targetH = bounds[3] - bounds[1];
		const targetArea = targetW * targetH;
		const scaleRatio = currentArea > 0 && targetArea > 0
			? Math.max(currentArea / targetArea, targetArea / currentArea)
			: 1;

		// 距離ベース: 近い→短い、遠い→長い
		const distDuration = dist * 100;
		// スケール差ベース: 比率が大きいほど長く（対数スケール）
		const scaleDuration = Math.log2(Math.max(1, scaleRatio)) * 120;
		const duration = Math.max(
			300,
			Math.min(MAP_ANIMATION_DURATION, Math.max(distDuration, scaleDuration))
		);

		if (singlePointFocus) {
			map.flyTo({
				center: singlePointFocus.center,
				zoom: singlePointFocus.zoom,
				bearing: map.getBearing(),
				pitch: map.getPitch(),
				duration: 1000,
				easing: MAP_EASING
			});
			return;
		}

		if (_entry.metaData.center) {
			map.flyTo({
				center: _entry.metaData.center,
				zoom: ('minZoom' in _entry.style ? _entry.style.minZoom : null)
					?? _entry.metaData.minZoom + 1.5,
				bearing: map.getBearing(),
				pitch: map.getPitch(),
				duration: 1000,
				easing: MAP_EASING
			});
		} else {
			const camera = map.cameraForBounds(bounds, {
				bearing: map.getBearing(),
				padding: -100
			});

			if (!camera) return;

			map.flyTo({
				center: camera.center,
				zoom: camera.zoom,
				bearing: map.getBearing(),
				pitch: map.getPitch(),
				duration: 1000,
				easing: MAP_EASING
			});
		}
	};

	// フィーチャーをフォーカスするメソッド
	const focusFeature = async (feature: MapGeoJSONFeature) => {
		if (!map || !isMapValid(map)) return;
		const bbox = turfBbox(feature.geometry) as [number, number, number, number];

		map.fitBounds(bbox, {
			bearing: map.getBearing(),
			padding: 20,
			duration: 500
		});
	};

	const getElevation = (lngLat: LngLat): number | null => {
		if (!map || !isMapValid(map)) return null;
		map.queryTerrainElevation(lngLat);
		return null;
	};

	const getSpriteUrl = (id: string): string | undefined => {
		if (!map || !isMapValid(map)) return;

		const sprite = map.getSprite();

		if (!sprite) {
			console.warn('Sprite is not available yet.');
		}

		const target = sprite.find((s) => s.id === id);

		if (target) {
			const url = target.url;
			return url;
		} else {
			console.warn(`Sprite with id ${id} not found.`);
			return undefined;
		}
	};

	const getMapBounds = (): [number, number, number, number] => {
		if (!map || !isMapValid(map)) {
			console.warn('Map is not ready yet.');
			return [0, 0, 0, 0];
		}

		// 緯度をWebメルカトル（EPSG:3857）の制限範囲内にクランプする関数
		const clampLatitude = (lat: number): number => {
			return Math.max(WEB_MERCATOR_MIN_LAT, Math.min(WEB_MERCATOR_MAX_LAT, lat));
		};

		// 経度を正規化する関数（-180 ~ 180の範囲に収める）
		const normalizeLongitude = (lng: number): number => {
			// 経度を-180から180の範囲に正規化
			lng = lng % 360;
			if (lng > 180) {
				lng -= 360;
			} else if (lng < -180) {
				lng += 360;
			}
			return lng;
		};
		const bounds = map.getBounds();

		// 緯度を制限範囲内にクランプ
		const swLat = clampLatitude(bounds._sw.lat);
		const neLat = clampLatitude(bounds._ne.lat);

		// 経度を正規化
		let swLng = normalizeLongitude(bounds._sw.lng);
		let neLng = normalizeLongitude(bounds._ne.lng);

		// 180度線をまたぐ場合の処理
		if (swLng > neLng) {
			// 地図が180度線をまたいでいる場合は、西側の境界を使用
			swLng = WEB_MERCATOR_MIN_LNG;
			neLng = WEB_MERCATOR_MAX_LNG;
		}

		const bbox = [swLng, swLat, neLng, neLat] as [number, number, number, number];

		return bbox;
	};

	// ソースとレイヤーをすべてリセットするメソッド
	const resetAllSourcesAndLayers = () => {
		if (!map || !isMapValid(map)) {
			console.warn('Map is not ready yet.');
			return;
		}

		// 現在のスタイル情報を取得
		const style = map.getStyle();

		// sources と layers を保持
		const sources = { ...style.sources };
		const layers = [...style.layers];

		// レイヤーをすべて削除（ソースに依存しているため先に）
		for (const layer of layers) {
			if (map.getLayer(layer.id)) {
				map.removeLayer(layer.id);
			}
		}

		// ソースをすべて削除
		for (const sourceId in sources) {
			if (map.getSource(sourceId)) {
				map.removeSource(sourceId);
			}
		}

		// ソースを元通り追加
		for (const [sourceId, sourceDef] of Object.entries(sources)) {
			map.addSource(sourceId, sourceDef);
		}

		// レイヤーを元通り追加（元の順番を維持）
		for (const layer of layers) {
			map.addLayer(layer);
		}

		if (get(isTerrain3d)) {
			map.setTerrain({
				source: 'terrain',
				exaggeration: 1.0
			});
		}

		map.setProjection({ type: get(isGlobe) ? 'globe' : 'mercator' });
	};

	// 地形をリセットするメソッド
	const resetDem = () => {
		// TODO
		if (!map || !isMapValid(map)) return;
		map.setTerrain(null);
		map.removeSource('terrain');

		map.setTerrain({
			source: 'terrain',
			exaggeration: 1
		});

		resetAllSourcesAndLayers();
		terrainReload();
	};

	const setCursor = (cursor: CSSCursor | '') => {
		if (!map || !isMapValid(map)) return;
		const container = map.getCanvasContainer();
		if (!container) return;
		container.classList.remove('cursor-pointer-override', 'cursor-move-override');
		if (cursor === 'pointer') {
			container.classList.add('cursor-pointer-override');
		} else if (cursor === 'move') {
			container.classList.add('cursor-move-override');
		}
	};

	const createEventSubscriber = <T>(store: Writable<T | undefined | null>) => {
		return (callback: (event: T) => void) => {
			return store.subscribe((event) => {
				if (event) callback(event);
			});
		};
	};

	const setData = (
		sourceId: string,
		geojsonData:
			| string
			| Feature<Geometry, GeoJsonProperties>
			| FeatureCollection<Geometry, GeoJsonProperties>
	) => {
		if (!map || !isMapValid(map)) return;
		const source = map.getSource(sourceId) as GeoJSONSource;
		if (source) {
			source.setData(geojsonData as Parameters<GeoJSONSource['setData']>[0]);
		} else {
			console.warn(`Source with ID ${sourceId} does not exist.`);
		}
	};

	const fitBounds = (bounds: LngLatBoundsLike, options?: maplibregl.FitBoundsOptions) => {
		if (!map || !isMapValid(map)) return;
		map.fitBounds(bounds, options);
	};

	const flyTo = (lngLat: LngLat, options?: FlyToOptions) => {
		if (!map || !isMapValid(map)) return;
		map.flyTo({ center: lngLat, ...options });
	};

	const panToOrJumpTo = (lngLat: LngLat) => {
		if (!map || !isMapValid(map)) return;
		map.panTo(lngLat, { duration: 100 });
	};

	// インスタンス削除
	const remove = () => {
		if (!map) return;
		setMapMovingClass(false);
		deckUpdateId++;
		threeUpdateIds.main++;
		threeUpdateIds.preview++;
		mapCleanups.forEach((cleanup) => cleanup());
		mapCleanups = [];
		if (terrainReloadTimer !== null) {
			clearTimeout(terrainReloadTimer);
			terrainReloadTimer = null;
		}
		if (deckOverlay) {
			if (isDeckOverlayAdded && isMapValid(map)) {
				map.removeControl(deckOverlay as maplibregl.IControl);
			} else {
				deckOverlay.finalize();
			}
			deckOverlay = null;
		}
		isDeckOverlayAdded = false;
		releaseThreeLayer();
		currentTiles3dEntries.clear();
		tiles3dRuntime.clear();
		pointCloudRuntime.clear();
		voxelSpecs = [];
		voxelRuntime.clear();
		currentPointCloudEntries.clear();
		currentDeckVectorEntries.clear();

		lockOnMarker?.remove();
		if (isMapValid(map)) map.remove();
		clearAllCogViewportImages();
		clearAllWcsViewportImages();
		terminateCogViewportRuntime();
		releaseGeojsonProtocol();
		releaseEsriProtocol();
		releaseOgcFeatureProtocol();
		releaseWfsFeatureProtocol();
		releaseCogProtocol();
		releaseGeoZarrProtocol();
		releaseDemProtocol();
		releaseMbtilesProtocol();
		releaseTileIndexProtocol();
		releaseRegionalMeshProtocol();
		releaseH3Protocol();
		releaseS2Protocol();
		releasePlaneGridProtocol();
		releaseContourProtocol(maplibregl);
		map = null;
		set(null);

		clickEvent.set(null);
		contextMenuEvent.set(null);
		mousemoveEvent.set(null);
		mousedownEvent.set(null);
		mouseupEvent.set(null);
		mouseoverEvent.set(null);
		mouseoutEvent.set(null);
		rotateEvent.set(null);
		zoomEvent.set(null);
		setStyleEvent.set(null);
		isLoadingEvent.set(true);
		isStyleLoadEvent.set(null);
		onStyleDataEvent.set(null);
		moveStartEvent.set(null);
		moveEndEvent.set(null);
		resizeEvent.set(null);
		initEvent.set(null);
		onLoadEvent.set(null);
		onTerrainEvent.set(null);
		state.set({ bbox: [0, 0, 0, 0], zoom: 0, center: [0, 0], pitch: 0, bearing: 0 });
		HighlightLayerRegistry.clear();
		lockOnMarker = null;
	};

	const setLayoutProperty = <K extends keyof AllLayoutProperties>(
		layerId: string,
		name: K,
		value: AllLayoutProperties[K],
		options?: StyleSetterOptions
	) => {
		if (!map || !isMapValid(map)) return;
		try {
			if (map.getLayer(layerId)) {
				map.setLayoutProperty(layerId, name, value, options);
			} else {
				console.warn(`Layer with ID ${layerId} does not exist.`);
			}
		} catch (error) {
			console.error(`Error setting layout property for layer ${layerId}:`, error);
		}
	};

	const setTiles = (sourceId: string, tiles: string[]) => {
		if (!map || !isMapValid(map)) return;
		const source = map.getSource(sourceId) as RasterTileSource;
		if (source) {
			try {
				source.setTiles(tiles);
			} catch (error) {
				console.error(`Error setting tiles for source ${sourceId}:`, error);
			}
		} else {
			console.warn(`Source with ID ${sourceId} does not exist.`);
		}
	};

	const setImage = (
		sourceId: string,
		image: {
			url: string;
			coordinates: Coordinates;
		}
	) => {
		if (!map || !isMapValid(map)) return;
		const source = map.getSource(sourceId) as ImageSource;
		if (source) {
			source.updateImage(image);
		} else {
			console.warn(`Source with ID ${sourceId} does not exist.`);
		}
	};

	const getLayer = (layerId: string) => {
		if (!map || !isMapValid(map)) return undefined;
		return map.getLayer(layerId);
	};

	const setCamera = (lngLat: maplibregl.LngLat, altitude?: number) => {
		if (!map) return;

		// https://github.com/maplibre/maplibre-gl-js/issues/4688
		const elevation = map.queryTerrainElevation(lngLat);

		map.setCenterClampedToGround(false);
		map.setCenterElevation(elevation ? elevation : (altitude ?? 0));
	};

	const resetCamera = () => {
		if (!map) return;

		map.setCenterClampedToGround(true); // 地形に中心点を吸着させる
		map.setCenterElevation(0);
	};

	return {
		subscribe,
		// 処理
		init,
		isInitialized: () => get(initEvent),
		remove,
		addLockonMarker,
		removeLockonMarker,
		queryRenderedFeatures,
		pickTiles3D: (point: { x: number; y: number; }) =>
			tiles3dRuntime.get()?.pick(point) ?? null,
		setCursor,
		setData,
		setTiles,
		setImage,
		setStyle,
		setDeckOverlay,
		// Three.js 関連
		ensureThreeLayer,
		setThreeLayer,
		setTemporalModelTimeStep,
		setModelStyle,
		loadIfcPartColorAttributes,
		exportModelAsGlb,
		setTiles3DStyleEntries,
		setPointCloudStyleEntries,
		setDeckModelStyleEntries,
		setDeckModelVisibility,
		setDeckModelOpacity,
		setDeckPointCloudPointSize,
		setDeckTiles3DMeshStyle,
		setDeckVectorColor,
		setModelAnimationState,
		setPmxMorphState,
		setHighlightLayers,
		syncPatternAnimation,
		clearHighlightLayers,
		setFilter,
		setLayoutProperty,
		setBearing: (bearing: number) => map?.setBearing(bearing),
		setPitch: (pitch: number) => map?.setPitch(pitch),
		setZoom: (zoom: number) => map?.setZoom(zoom),
		setCamera,
		resetCamera,
		fitBounds,
		panTo,
		panToPoi,
		flyTo,
		easeTo,
		panToOrJumpTo,
		focusLayer,
		jumpToFac: jumpToFac,
		terrainReload: terrainReload, // 地形をリロードするメソッド
		toggleTerrain,
		resetDem: resetDem, // 地形をリセットするメソッド
		resetAllSourcesAndLayers: resetAllSourcesAndLayers, // ソースとレイヤーをリセットするメソッド
		triggerRepaint: () => {
			if (!map) return;
			map.triggerRepaint();
		},

		// 取得
		getLockonMarker: () => lockOnMarker,
		getMap: () => map,
		getZoom: () => map?.getZoom(),
		getCenter: () => map?.getCenter(),
		getPitch: () => map?.getPitch(),
		getBearing: () => map?.getBearing(),
		getTerrain: () => map?.getTerrain(),
		getElevation: getElevation,
		getLayer,
		getSource: (sourceId: string) => map?.getSource(sourceId),
		getState: () => get(state),
		getImage: (id: string) => map?.getImage(id),
		getMapBounds,
		getSpriteUrl,
		getCanvas: () => map?.getCanvas(),
		getMapContainer: getMapContainer, // マップコンテナを取得するメソッド

		// リスナー
		onSetStyle: createEventSubscriber(setStyleEvent), // スタイル設定イベントの購読用メソッド
		onResize: createEventSubscriber(resizeEvent), // リサイズイベントの購読用メソッド
		onLoad: createEventSubscriber(onLoadEvent), // onloadイベントの購読用メソッド
		onClick: createEventSubscriber(clickEvent), // クリックイベント
		onContextMenu: createEventSubscriber(contextMenuEvent), // コンテキストメニューイベント
		onMouseover: createEventSubscriber(mouseoverEvent), // マウスオーバーイベントの購読用メソッド
		onMouseout: createEventSubscriber(mouseoutEvent), // マウスアウトイベントの購読用メソッド
		onMousemove: createEventSubscriber(mousemoveEvent), // マウスムーブイベントの購読用メソッド
		onMouseDown: createEventSubscriber(mousedownEvent), // マウスダウンイベントの購読用メソッド
		onMouseUp: createEventSubscriber(mouseupEvent), // マウスアップイベントの購読用メソッド
		onRotate: createEventSubscriber(rotateEvent), // 回転イベントの購読用メソッド
		onZoom: createEventSubscriber(zoomEvent), // ズームイベントの購読用メソッド
		onMoveStart: createEventSubscriber(moveStartEvent), // マップ移動開始イベントの購読用メソッド
		onMoveEnd: createEventSubscriber(moveEndEvent), // マップ移動イベントの購読用メソッド
		onLoading: createEventSubscriber(isLoadingEvent), // ローディングイベントの購読用メソッド
		onInitialized: createEventSubscriber(initEvent), // 初期化イベントの購読用メソッド
		onStyleLoad: createEventSubscriber(isStyleLoadEvent), // スタイルロードイベントの購読用メソッド
		onStateChange: state.subscribe, // マップの状態を購読するメソッド
		onTerrain: createEventSubscriber(onTerrainEvent), // 地形イベントの購読用メソッド

		// プロトコル管理
		ensureGeojsonProtocol,
		releaseGeojsonProtocol,
		ensureEsriProtocol,
		releaseEsriProtocol,
		ensureOgcFeatureProtocol,
		releaseOgcFeatureProtocol,
		ensureWfsFeatureProtocol,
		releaseWfsFeatureProtocol,
		ensureCogProtocol,
		releaseCogProtocol,
		ensureGeoZarrProtocol,
		releaseGeoZarrProtocol,
		ensureDemProtocol,
		releaseDemProtocol,
		ensureMbtilesProtocol,
		releaseMbtilesProtocol,
		ensureTileIndexProtocol,
		releaseTileIndexProtocol,
		ensureRegionalMeshProtocol,
		releaseRegionalMeshProtocol,
		ensureS2Protocol,
		releaseS2Protocol,
		ensureH3Protocol,
		releaseH3Protocol,
		ensurePlaneGridProtocol,
		releasePlaneGridProtocol,
		ensureContourProtocol: () => ensureContourProtocol(maplibregl),
		releaseContourProtocol: () => releaseContourProtocol(maplibregl)
	};
};

export const mapStore = createMapStore();
