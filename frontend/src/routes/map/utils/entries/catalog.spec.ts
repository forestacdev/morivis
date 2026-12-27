import type { MorivisLayerEntry, MorivisLayerEntryCatalogItem } from '$routes/map/data/types';
import { describe, expect, it, vi } from 'vitest';
import { mergeResolvedLayerEntry } from './catalog-hydration';
import { createCatalogResolver } from './catalog-resolver';

const createEntry = (pending = false): MorivisLayerEntry => ({
	id: 'test-entry',
	type: 'raster',
	format: { type: 'image', url: 'https://example.invalid/{z}/{x}/{y}.png' },
	metaData: {
		name: 'test-entry',
		attribution: '',
		location: '不明',
		tags: [],
		bounds: [0, 0, 1, 1],
		minZoom: 0,
		maxZoom: 10,
		tileSize: 256,
		xyzImageTile: { x: 0, y: 0, z: 0 },
		needsLazyHydration: pending
	},
	interaction: { clickable: false },
	style: {
		type: 'basemap',
		opacity: 1,
		visible: true,
		preset: 'default',
		hueRotate: 0,
		brightnessMin: 0,
		brightnessMax: 1,
		saturation: 0,
		contrast: 0
	}
});

const createItems = (loadEntry: () => Promise<MorivisLayerEntry>) =>
	new Map<string, MorivisLayerEntryCatalogItem>([
		['test-entry', { entry: createEntry(true), loadEntry }]
	]);

describe('catalog resolver', () => {
	it('does not load details for lookup; shares concurrent loads and caches the result', async () => {
		let finish!: (entry: MorivisLayerEntry) => void;
		const load = vi.fn(() =>
			new Promise<MorivisLayerEntry>((resolve) => {
				finish = resolve;
			})
		);
		const onResolve = vi.fn();
		const resolver = createCatalogResolver(createItems(load), onResolve);
		expect(resolver.find('test-entry')?.metaData.needsLazyHydration).toBe(true);
		expect(load).not.toHaveBeenCalled();
		const first = resolver.resolve('test-entry');
		const second = resolver.resolve('test-entry');
		await Promise.resolve();
		const full = createEntry();
		finish(full);
		const loaded = await first;
		expect(loaded).toEqual(full);
		expect(loaded?.style).not.toBe(full.style);
		expect(await second).toBe(loaded);
		expect(await resolver.resolve('test-entry')).toBe(loaded);
		expect(resolver.find('test-entry')).toBe(loaded);
		expect(load).toHaveBeenCalledTimes(1);
		expect(onResolve).toHaveBeenCalledTimes(1);
	});

	it('retries after rejection without caching the fallback', async () => {
		const load = vi.fn().mockRejectedValueOnce(new Error('test-failure'))
			.mockResolvedValueOnce(createEntry());
		const resolver = createCatalogResolver(createItems(load), vi.fn());
		await expect(resolver.resolve('test-entry')).rejects.toThrow('test-failure');
		expect(resolver.find('test-entry')?.metaData.needsLazyHydration).toBe(true);
		expect((await resolver.resolve('test-entry'))?.metaData.needsLazyHydration).toBe(false);
		expect(load).toHaveBeenCalledTimes(2);
	});

	it('does not load an unknown ID and rejects mismatched details', async () => {
		const load = vi.fn(async () => ({ ...createEntry(), id: 'test-other' }));
		const resolver = createCatalogResolver(createItems(load), vi.fn());
		expect(await resolver.resolve('test-missing')).toBeNull();
		expect(load).not.toHaveBeenCalled();
		await expect(resolver.resolve('test-entry')).rejects.toThrow('ID mismatch');
	});
});

describe('catalog hydration', () => {
	it('uses full styling for a fallback while retaining visibility and opacity changes', () => {
		const fallback = createEntry(true);
		fallback.style.visible = false;
		fallback.style.opacity = 0.3;
		const full = createEntry();
		if (full.style.type === 'basemap') full.style.saturation = 0.5;
		full.interaction.clickable = true;
		const merged = mergeResolvedLayerEntry(fallback, full);
		expect(merged.style).toEqual({ ...full.style, visible: false, opacity: 0.3 });
		expect(merged.interaction.clickable).toBe(true);
		expect(merged.metaData.needsLazyHydration).toBe(false);
	});

	it('preserves styling and interaction restored from a saved entry', () => {
		const saved = createEntry();
		const full = createEntry();
		if (saved.style.type === 'basemap') saved.style.contrast = 0.6;
		saved.interaction.clickable = true;
		const merged = mergeResolvedLayerEntry(saved, full);
		expect(merged.style).toBe(saved.style);
		expect(merged.interaction).toBe(saved.interaction);
	});
});
