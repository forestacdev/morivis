import { get, writable } from 'svelte/store';
import type { MorivisLayerEntry } from '../../src/routes/map/data/types';
import type { RasterBaseMapStyle, RasterImageEntry } from '../../src/routes/map/data/types/raster';

// 通信・Worker・アプリ全体のストアだけを置き換え、カードとgetLayerImageは実装を使う。
export const thumbnail = 'data:image/svg+xml,' + encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="#678956"/></svg>'
);
const activeIds = writable<string[]>([]);
export const activeLayerIdsStore = {
	subscribe: activeIds.subscribe,
	has: (id: string) => get(activeIds).includes(id),
	add: (id: string) => activeIds.update(ids => [...ids, id]),
	remove: (id: string) => activeIds.update(ids => ids.filter(value => value !== id))
};
export const isMobile = writable(false);
export const showDataMenu = writable(true);
export const showNotification = () => {};
export const showLayerAddedNotification = () => {};
export const checkPc = () => true;
export const resolveRequestUrl = (url: string) => url;
export const getBaseMapImageUrl = () => 'https://thumbnail.example.invalid/background.png';

let rejectPending: (() => void) | undefined;
export const finishPending = () => rejectPending?.();
export const getRasterImageUrl = async (entry: MorivisLayerEntry): Promise<string | undefined> => {
	if (entry.id === 'rejected') throw new Error('Fixture thumbnail generation failed');
	if (entry.id === 'empty') return undefined;
	if (entry.id === 'pending') {
		return new Promise((_, reject) => {
			rejectPending = () => reject(new Error('Fixture delayed failure'));
		});
	}
	return thumbnail;
};
export const generatePmtilesImageUrl = getRasterImageUrl;
export const generateVectorImageUrl = getRasterImageUrl;

export const createEntry = (id: string): RasterImageEntry<RasterBaseMapStyle> => ({
	id,
	type: 'raster',
	format: { type: 'image', url: 'https://thumbnail.example.invalid/{z}/{x}/{y}.png' },
	metaData: {
		name: `test-${id}`,
		attribution: 'test-source',
		location: '全国',
		tags: [],
		bounds: [0, 0, 1, 1],
		minZoom: 0,
		maxZoom: 1,
		tileSize: 256,
		...(id === 'broken' ? { mapImage: 'https://thumbnail.example.invalid/missing.png' } : {}),
		...(id === 'cover' ? { coverImage: 'https://thumbnail.example.invalid/cover.png' } : {}),
		...(id === 'healthy-cover' ? { coverImage: thumbnail } : {})
	},
	style: {
		type: 'basemap',
		visible: true,
		opacity: 1,
		preset: 'default',
		hueRotate: 0,
		brightnessMin: 0,
		brightnessMax: 1,
		saturation: 0,
		contrast: 0
	},
	interaction: { clickable: false }
});

export const checkMobileWidth = () => false;
export const resetLayersConfirm = async () => false;
const mapState = writable({ bbox: [0, 0, 1, 1] as [number, number, number, number] });
export const mapStore = { onStateChange: mapState.subscribe };
export const geoDataEntries: MorivisLayerEntry[] = [];
export const setRecommendedEntries = (ids: string[]) => {
	geoDataEntries.splice(
		0,
		geoDataEntries.length,
		...ids.map((id, index) => {
			const entry = createEntry(id);
			return {
				...entry,
				metaData: { ...entry.metaData, name: `${String(index).padStart(2, '0')}-${id}` }
			};
		})
	);
	mapState.set({ bbox: [0, 0, 1, 1] });
};
