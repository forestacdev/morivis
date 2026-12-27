import { describe, expect, it } from 'vitest';
import type { MorivisLayerEntry } from '../src/routes/map/data/types';
import {
	createCatalogFallback,
	createCatalogModule,
	isCatalogEntryFile
} from './entry-catalog-plugin';

const entry = {
	id: 'test-entry',
	type: 'vector',
	format: {
		type: 'mvt',
		geometryType: 'Polygon',
		url: 'https://example.invalid/{z}/{x}/{y}.pbf'
	},
	metaData: { name: 'test-entry', tags: [], bounds: [0, 0, 1, 1] },
	interaction: { clickable: true },
	style: { type: 'fill', opacity: 0.7, colors: { key: 'test-detail-colors' } },
	properties: { fields: [{ key: 'test-detail-field' }] },
	auxiliaryLayers: { layers: [{ id: 'test-detail-auxiliary' }] }
} as unknown as MorivisLayerEntry;

describe('entry catalog generation', () => {
	it('excludes helpers, tests, index files and existing remote lazy entries', () => {
		expect(isCatalogEntryFile('vector/test-entry.ts')).toBe(true);
		for (
			const file of [
				'_helper.ts',
				'_helpers/test.ts',
				'vector/index.ts',
				'test.spec.ts',
				'test.test.ts',
				'lazy/test.ts'
			]
		) {
			expect(isCatalogEntryFile(file)).toBe(false);
		}
	});

	it('keeps listing metadata and URLs but removes detailed styles, properties and auxiliaries', () => {
		const defaults = { ...entry.style, colors: { key: 'test-default' } } as typeof entry.style;
		const fallback = createCatalogFallback(entry, { fill: defaults });
		expect(fallback.metaData.name).toBe('test-entry');
		expect(fallback.format).toEqual(entry.format);
		expect(fallback.metaData.needsLazyHydration).toBe(true);
		expect(JSON.stringify(fallback)).not.toContain('test-detail');
		expect(JSON.stringify(entry)).toContain('test-detail-colors');
	});

	it('omits long raster legends from listing entries', () => {
		const raster = {
			...entry,
			type: 'raster',
			style: {
				type: 'categorical',
				opacity: 1,
				legend: { colors: ['#123456'], labels: ['test-detail-legend'] }
			}
		} as unknown as MorivisLayerEntry;
		expect(JSON.stringify(createCatalogFallback(raster, {}))).not.toContain(
			'test-detail-legend'
		);
	});

	it('emits dynamic detail imports and independent fallback styles', async () => {
		const file = 'data:text/javascript,throw new Error("test-detail-loaded")';
		const source = createCatalogModule([{ file, entry }, {
			file,
			entry: { ...entry, id: 'test-other' }
		}]);
		// A detail module that throws must not run while the catalogue itself is evaluated.
		const url = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
		const { default: items } = await import(/* @vite-ignore */ url);
		expect(items).toHaveLength(2);
		expect(items[0].entry.style).not.toBe(items[1].entry.style);
		await expect(items[0].loadEntry()).rejects.toThrow('test-detail-loaded');
	});
});
