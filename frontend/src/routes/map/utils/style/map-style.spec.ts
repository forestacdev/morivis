import { MAP_FONT_DATA_PATH } from '$routes/constants';
import type { AttributionKey } from '$routes/map/data/entries/_meta_data/_attribution';
import type { MorivisLayerEntry } from '$routes/map/data/types';
import type { FeatureCollection } from '$routes/map/types/geojson';
import { describe, expect, it, vi } from 'vitest';
import { createLayersItems } from '../layers';
import { createEntryBoundsStyle } from '../layers/entry-bounds';
import { createSourcesItems } from '../sources';
import { createMapStyle, type MapStyleInput, type PreparedMapStyle } from './map-style';

vi.mock('$routes/map/data/entries/_meta_data/_attribution', () => ({
	getAttribution: (key: string) => ({ name: key })
}));

const emptyData = (): FeatureCollection => ({ type: 'FeatureCollection', features: [] });
// 描画仕様が参照する最小構造。カタログや実データを読み込まない。
const rasterEntry = (id: string): MorivisLayerEntry => ({
	id,
	type: 'raster',
	format: { type: 'image', url: `https://example.test/${id}/{z}/{x}/{-y}.png` },
	metaData: {
		name: id,
		attribution: `${id}-attribution` as AttributionKey,
		minZoom: 0,
		maxZoom: 16,
		bounds: [0, 0, 1, 1],
		tileSize: 256
	},
	interaction: { clickable: true },
	style: {
		type: 'basemap',
		visible: true,
		opacity: 0.7,
		hueRotate: 0,
		brightnessMin: 0,
		brightnessMax: 1,
		saturation: 0,
		contrast: 0
	}
} as MorivisLayerEntry);
const input = (): MapStyleInput => ({
	entries: [rasterEntry('test-main')],
	mcaGridEntries: [],
	showDataEntry: null,
	baseMap: null,
	showHillshade: false,
	showStreetView: false,
	showLine: false,
	showLabel: false,
	isIsolatedPreview: false,
	isGeoRefRegistrationActive: false,
	geoRefPreviewData: null,
	previewOpacity: 0.5,
	isZoneRegistrationActive: false,
	selectedEpsgCode: '4326',
	showXYZTile: false,
	showRegionalMesh: false,
	showPlaneGrid: false,
	planeGridZone: 1,
	showH3: false,
	showS2: false,
	showTopographicSheets: false,
	showContour: false,
	isGlobe: false,
	showModelView: false,
	isTerrain3d: false,
	streetViewPointData: emptyData(),
	streetViewLineData: emptyData(),
	drawGeojsonData: emptyData(),
	zoneBboxGeojsonData: emptyData(),
	searchGeojsonData: null
});
const resources = (): PreparedMapStyle => ({
	prepared: {},
	previewPrepared: {},
	referenceStyle: { sources: {}, layers: [] }
});

describe('明示的入力による地図style生成', () => {
	it('通常表示と独立プレビューで分割フォントとglyphsのフォールバックを併用する', () => {
		for (const isIsolatedPreview of [false, true]) {
			const { style } = createMapStyle({ ...input(), isIsolatedPreview }, resources());
			expect(Object.keys(style['font-faces'] ?? {})).not.toHaveLength(0);
			expect(style.glyphs).toBe(MAP_FONT_DATA_PATH);
		}
	});

	it('図郭のオン・オフに合わせて描画仕様と出典を更新する', () => {
		const enabled = createMapStyle({ ...input(), showTopographicSheets: true }, resources());
		expect(enabled.style.sources['topographic-sheets-25000']).toBeDefined();
		expect(enabled.style.layers.some(layer => layer.id === 'topographic-sheets-25000-line'))
			.toBe(true);
		expect(enabled.metadata.attributions).toContain('国土地理院');
		const disabled = createMapStyle(input(), resources());
		expect(disabled.style.sources['topographic-sheets-25000']).toBeUndefined();
		expect(disabled.style.layers.some(layer => layer.id.startsWith('topographic-sheets-')))
			.toBe(false);
		expect(disabled.metadata.attributions).not.toContain('国土地理院');
	});

	it('位置合わせ済みの図面画像は四隅を保持し、通常のタイル画像と区別する', () => {
		const entry = rasterEntry('test-drawing');
		if (entry.type !== 'raster' || entry.format.type !== 'image') throw new Error('test-type');
		entry.format.url = 'data:image/png;base64,dGVzdA==';
		entry.metaData.imageCorners = [[0, 2], [3, 3], [2, 0], [0, 0]];
		const result = createMapStyle({ ...input(), entries: [entry] }, resources());
		expect(result.style.sources['test-drawing_source']).toEqual({
			type: 'image',
			url: entry.format.url,
			coordinates: entry.metaData.imageCorners
		});
		expect(result.style.layers.find((layer) => layer.id === 'test-drawing')?.type).toBe(
			'raster'
		);
	});

	it('同じ入力で同じ結果を返し、入力entryを変更しない', () => {
		const state = input();
		const before = structuredClone(state);
		const first = createMapStyle(state, resources());
		expect(createMapStyle(state, resources())).toEqual(first);
		expect(state).toEqual(before);
		expect(first.metadata.clickableRasterIds).toEqual(['test-main']);
		expect(first.metadata.attributions).toEqual(['test-main-attribution']);
		expect(first.style.sources['test-main_source']).toMatchObject({
			scheme: 'tms',
			tiles: ['https://example.test/test-main/{z}/{x}/{y}.png']
		});
	});

	it('プレビューの生成はmainのクリック対象を上書きせず、表示中の帰属を合算する', () => {
		const state = { ...input(), showDataEntry: rasterEntry('test-preview') };
		const result = createMapStyle(state, resources());
		expect(result.metadata.clickableRasterIds).toEqual(['test-main']);
		expect(result.metadata.attributions).toEqual([
			'test-main-attribution',
			'test-preview-attribution'
		]);
		expect(result.style.layers.findIndex((layer) => layer.id === 'test-main')).toBeLessThan(
			result.style.layers.findIndex((layer) => layer.id === 'test-preview')
		);
	});

	it('独立プレビューではmainのソース・クリック対象・帰属を除く', () => {
		const result = createMapStyle({
			...input(),
			isIsolatedPreview: true,
			showDataEntry: rasterEntry('test-preview'),
			showStreetView: true
		}, resources());
		expect(result.style.sources['test-main_source']).toBeUndefined();
		expect(result.metadata.clickableRasterIds).toEqual([]);
		expect(result.metadata.clickableVectorIds).toEqual([]);
		expect(result.metadata.attributions).toEqual(['test-preview-attribution']);
	});

	it('派生グリッドはpreviewより上に置き、クリック対象に混ぜない', () => {
		const grid = rasterEntry('test-grid');
		const result = createMapStyle({
			...input(),
			mcaGridEntries: [grid],
			showDataEntry: rasterEntry('test-preview')
		}, resources());
		const ids = result.style.layers.map((layer) => layer.id);
		expect(ids.indexOf('test-grid')).toBeGreaterThan(ids.indexOf('test-preview'));
		expect(result.metadata.clickableRasterIds).toEqual(['test-main']);
	});

	it('地形・等高線・投影は準備済み値と表示設定だけで決まる', () => {
		const result = createMapStyle({ ...input(), isGlobe: true, isTerrain3d: true }, {
			...resources(),
			contourDem: {
				contourTiles: 'test-contour://{z}/{x}/{y}',
				sharedDemTiles: 'test-dem://{z}/{x}/{y}'
			}
		});
		expect(result.style.projection).toEqual({ type: 'globe' });
		expect(result.style.terrain).toEqual({ source: 'terrain', exaggeration: 1 });
		expect(result.style.sources.terrain).toMatchObject({ tiles: ['test-dem://{z}/{x}/{y}'] });
		expect(result.style.sources['aux-contours']).toMatchObject({
			tiles: ['test-contour://{z}/{x}/{y}']
		});
	});

	it('非表示entryの帰属・クリック対象を除き、street viewはmainのみ有効にする', () => {
		const hidden = rasterEntry('test-hidden');
		hidden.style.visible = false;
		const options = {
			entries: [hidden],
			baseMap: null,
			showStreetView: true,
			showHillshade: false
		};
		const main = createLayersItems({ ...options, mode: 'main' });
		const preview = createLayersItems({ ...options, mode: 'preview' });
		expect(main.attributions).toEqual([]);
		expect(main.clickableRasterIds).toEqual([]);
		expect(main.clickableVectorIds).toEqual([
			'@street_view_line_layer',
			'@street_view_circle_layer'
		]);
		expect(preview.layers).toEqual([]);
		expect(preview.clickableVectorIds).toEqual([]);
	});

	it('GeoJSONは取得済み入力だけを使い、後続の別の入力に影響されない', () => {
		const entry = {
			...rasterEntry('test-vector'),
			type: 'vector',
			format: { type: 'geojson', url: 'https://example.test/test.geojson' }
		} as MorivisLayerEntry;
		const data = emptyData();
		const options = { entries: [entry], baseMap: null, mode: 'preview' as const };
		const first = createSourcesItems({
			...options,
			prepared: { 'test-vector': { geojson: data } }
		});
		createSourcesItems({
			...options,
			prepared: {
				'test-vector': {
					geojson: {
						type: 'FeatureCollection',
						features: [{
							type: 'Feature',
							properties: {},
							geometry: { type: 'Point', coordinates: [1, 2] }
						}]
					}
				}
			}
		});
		expect(first['test-vector_source']).toMatchObject({
			data: { type: 'FeatureCollection', features: [] }
		});
	});
	it('WCSとviewport COGは同じ空画像から始まり、COG metadata未取得時はentryへfallbackする', () => {
		const wcs = {
			...rasterEntry('test-wcs'),
			format: { type: 'wcs', url: 'https://example.test/test-wcs' }
		} as MorivisLayerEntry;
		const cog = {
			...rasterEntry('test-cog'),
			format: { type: 'cog', url: 'https://example.test/test-cog.tif', mode: 'viewport' },
			style: {
				type: 'tiff',
				visualization: {
					mode: 'single',
					uniformsData: { single: { index: 0, min: 0, max: 1, colorMap: 'hsv' } }
				}
			}
		} as MorivisLayerEntry;
		const options = {
			entries: [wcs, cog],
			prepared: {},
			mode: 'preview' as const,
			baseMap: null
		};
		const sources = createSourcesItems(options);
		expect(sources['test-wcs_source']).toMatchObject({
			type: 'image',
			coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]]
		});
		expect(sources['test-cog_source']).toEqual(sources['test-wcs_source']);
		const tileCog = { ...cog, format: { ...cog.format, mode: 'tile' } } as MorivisLayerEntry;
		expect(createSourcesItems({ ...options, entries: [tileCog] })['test-cog_source'])
			.toMatchObject({ type: 'raster', tileSize: 256, minzoom: 0, maxzoom: 16 });
	});

	it('独立previewの全レイヤーが解決可能なsourceを持つ', () => {
		const result = createMapStyle({
			...input(),
			baseMap: 'satellite',
			isIsolatedPreview: true,
			showDataEntry: rasterEntry('test-preview')
		}, resources());
		for (const layer of result.style.layers) {
			if ('source' in layer) expect(result.style.sources[layer.source]).toBeDefined();
		}
		expect(
			createSourcesItems({
				entries: [rasterEntry('test-preview')],
				prepared: {},
				mode: 'preview',
				baseMap: null
			})
		).toHaveProperty('test-preview_source');
	});
});

it('複数プレビューをすべて同じstyleへ含め、選択カードだけ変わっても図形を残す', () => {
	const previewEntries = [rasterEntry('test-preview-a'), rasterEntry('test-preview-b')];
	const state = {
		...input(),
		previewEntries,
		showDataEntry: previewEntries[0],
		isIsolatedPreview: true
	};
	const first = createMapStyle(state, resources());
	for (const entry of previewEntries) {
		expect(first.style.sources[`${entry.id}_source`]).toBeDefined();
		expect(first.style.layers.some(layer => layer.id === entry.id)).toBe(true);
	}
	expect(first.style.sources['test-main_source']).toBeUndefined();
	const second = createMapStyle({ ...state, showDataEntry: previewEntries[1] }, resources());
	expect(second.style).toEqual(first.style);
	expect([...second.metadata.attributions].sort()).toEqual([
		'test-preview-a-attribution',
		'test-preview-b-attribution'
	]);
	const registered = createMapStyle({ ...input(), entries: previewEntries }, resources());
	expect([...registered.metadata.clickableRasterIds].sort()).toEqual([
		'test-preview-a',
		'test-preview-b'
	]);
});

describe('最小ズーム未満のデータ範囲', () => {
	it('boundsを閉じた矩形にし、本体の表示開始ズームで範囲表示を終了する', () => {
		const entry = rasterEntry('test-bounds');
		entry.metaData.minZoom = 8;
		const result = createMapStyle({ ...input(), entries: [entry] }, resources());
		expect(result.style.sources['@entry-bounds:test-bounds']).toMatchObject({
			type: 'geojson',
			data: {
				type: 'FeatureCollection',
				features: [{
					type: 'Feature',
					properties: { entryId: entry.id },
					geometry: {
						type: 'Polygon',
						coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]]
					}
				}]
			}
		});
		const boundsLayers = result.style.layers.filter(layer =>
			layer.id.startsWith('@entry-bounds:')
		);
		expect(boundsLayers.map(layer => layer.type)).toEqual(['fill', 'line']);
		for (const layer of boundsLayers) {
			expect(layer).toMatchObject({ minzoom: 0, maxzoom: 8 });
			expect(layer.maxzoom).toBe(
				result.style.layers.find(layer => layer.id === entry.id)?.minzoom
			);
		}
		expect(result.metadata.clickableRasterIds).toEqual([entry.id]);
		expect(result.metadata.clickableVectorIds).toEqual([]);
	});

	it('表示下限が0、非表示、無効なboundsのデータには範囲を生成しない', () => {
		const hidden = rasterEntry('test-hidden');
		hidden.metaData.minZoom = 8;
		hidden.style.visible = false;
		const invalid = rasterEntry('test-invalid');
		invalid.metaData.minZoom = 8;
		invalid.metaData.bounds = [0, 0, Number.NaN, 1];
		const empty = rasterEntry('test-empty');
		empty.metaData.minZoom = 8;
		empty.metaData.bounds = [0, 0, 0, 0];
		expect(createEntryBoundsStyle([rasterEntry('test-zero'), hidden, invalid, empty]))
			.toEqual({ sources: {}, layers: [] });
	});

	it('プレビューを優先して重複を避け、表示下限の変更と削除を反映する', () => {
		const entry = rasterEntry('test-shared');
		entry.metaData.minZoom = 8;
		const preview = structuredClone(entry);
		if (preview.type !== 'raster') throw new Error('test-type');
		preview.style.minZoom = 6.5;
		const state = { ...input(), entries: [entry], previewEntries: [preview] };
		const result = createMapStyle(state, resources());
		expect(result.style.layers.filter(layer => layer.id.startsWith('@entry-bounds:')))
			.toEqual([
				expect.objectContaining({ type: 'fill', maxzoom: 6.5 }),
				expect.objectContaining({ type: 'line', maxzoom: 6.5 })
			]);
		const isolated = createMapStyle({
			...state,
			entries: [{ ...entry, id: 'test-main-only' }],
			isIsolatedPreview: true
		}, resources());
		expect(isolated.style.sources['@entry-bounds:test-main-only']).toBeUndefined();
		expect(isolated.style.sources['@entry-bounds:test-shared']).toBeDefined();
		const removed = createMapStyle({ ...input(), entries: [] }, resources());
		expect(removed.style.sources['@entry-bounds:test-shared']).toBeUndefined();
		expect(removed.style.layers.some(layer => layer.id.startsWith('@entry-bounds:'))).toBe(
			false
		);
	});

	it('日付変更線をまたぐ範囲を東西2つの矩形に分割する', () => {
		const entry = rasterEntry('test-wrapped');
		entry.metaData.minZoom = 8;
		entry.metaData.bounds = [170, 0, -170, 1];
		const result = createEntryBoundsStyle([entry]);
		expect(result.sources['@entry-bounds:test-wrapped']).toMatchObject({
			data: {
				features: [
					{
						geometry: {
							coordinates: [[[170, 0], [180, 0], [180, 1], [170, 1], [170, 0]]]
						}
					},
					{
						geometry: {
							coordinates: [[[-180, 0], [-170, 0], [-170, 1], [-180, 1], [-180, 0]]]
						}
					}
				]
			}
		});
	});
});

describe('確定済みの描画データ', () => {
	it('描画モード終了後も地物に対応するレイヤーを通常のstyleから描画する', () => {
		const drawing = {
			...input(),
			drawGeojsonData: {
				type: 'FeatureCollection' as const,
				features: [{
					type: 'Feature' as const,
					geometry: { type: 'Point' as const, coordinates: [1, 2] },
					properties: { id: 'test-point', color: '#ff0000', opacity: 1 }
				}]
			}
		};
		const result = createMapStyle(drawing, resources());
		expect(result.style.sources.draw_source).toMatchObject({
			type: 'geojson',
			data: drawing.drawGeojsonData
		});
		expect(
			result.style.layers.filter(layer => layer.id.startsWith('@draw_')).map(layer =>
				layer.type
			)
		)
			.toEqual(['circle']);
	});
});
