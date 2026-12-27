import { WEB_MERCATOR_JAPAN_BOUNDS } from '$routes/map/data/entries/_meta_data/_bounds';
import type { MorivisLayerEntry } from '$routes/map/data/types';
import { describe, expect, it, vi } from 'vitest';
import { createEntryBoundsStyle } from './entry-bounds';
import { getEntryBoundsInteraction } from './interaction';

// 全国範囲の判定も実在座標ではなく架空の設定値で確認する。
vi.mock('$routes/map/data/entries/_meta_data/_bounds', async importOriginal => ({
	...await importOriginal<Record<string, unknown>>(),
	WEB_MERCATOR_JAPAN_BOUNDS: [2, 3, 4, 5]
}));

const entry = (): MorivisLayerEntry => ({
	id: 'test-bounds',
	type: 'raster',
	metaData: { name: 'test-bounds', minZoom: 8, bounds: [0, 0, 1, 1] },
	style: { type: 'basemap', visible: true, opacity: 0.7 }
} as MorivisLayerEntry);

describe('自動範囲表示の除外', () => {
	it('全国boundsは配列が複製されていても除外し、地域boundsは残す', () => {
		const national = entry();
		national.metaData.bounds = [...WEB_MERCATOR_JAPAN_BOUNDS];
		expect(createEntryBoundsStyle([national])).toEqual({ sources: {}, layers: [] });
		expect(createEntryBoundsStyle([entry()]).layers).toHaveLength(2);
	});

	it.each([
		{ layers: [] },
		{ layers: [{ id: 'test-auxiliary', type: 'background' as const }] }
	])(
		'補助レイヤーの定義があれば、自動範囲を追加しない: $layers',
		({ layers }) => {
			const withAuxiliary = { ...entry(), auxiliaryLayers: { layers } };
			expect(createEntryBoundsStyle([withAuxiliary])).toEqual({ sources: {}, layers: [] });
		}
	);
});

describe('範囲クリックの移動先', () => {
	it.each([
		{ minZoom: 8, styleMinZoom: undefined, zoom: 8.5 },
		{ minZoom: 8, styleMinZoom: 10, zoom: 10.5 },
		{ minZoom: 12, styleMinZoom: 6, zoom: 12.5 }
	])('描画と配信の両方の表示下限を超える: $zoom', ({ minZoom, styleMinZoom, zoom }) => {
		const target = entry();
		target.metaData.minZoom = minZoom;
		if (target.type !== 'raster') throw new Error('test-type');
		target.style.minZoom = styleMinZoom;
		for (const layer of createEntryBoundsStyle([target]).layers) {
			expect(getEntryBoundsInteraction(layer.metadata)).toEqual({
				type: 'entry-bounds',
				center: [0.5, 0.5],
				zoom
			});
		}
	});

	it('日付変更線をまたぐ範囲の中心とズーム上限を保つ', () => {
		const target = entry();
		target.metaData.bounds = [170, 0, -170, 2];
		target.metaData.minZoom = 24;
		const [layer] = createEntryBoundsStyle([target]).layers;
		expect(getEntryBoundsInteraction(layer.metadata)).toEqual({
			type: 'entry-bounds',
			center: [180, 1],
			zoom: 24
		});
	});
});
