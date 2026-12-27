import type { MorivisLayerEntry, MorivisLayerEntryCatalogItem } from '$routes/map/data/types';
import { createCatalogResolver } from '$routes/map/utils/entries/catalog-resolver';
import { activeLayerIdsStore } from '$routes/stores/layers';
import staticCatalogItems from 'virtual:entry-catalog';

import { encode } from '$routes/map/utils/data/normalize';
import type { LayerType } from '$routes/map/utils/entries';
import { getLayerType } from '$routes/map/utils/entries';
import Fuse from 'fuse.js';

// 共通の初期化処理
// visible を true にする
const initData = (data: MorivisLayerEntry[]) => {
	try {
		data.forEach((value) => {
			value.style.visible = true;
		});
	} catch (e) {
		console.error(e);
		console.warn('初期化処理に失敗しました。');
	}

	return data;
};

const isDev = !import.meta.env.PROD;

type CatalogModule = { default: MorivisLayerEntryCatalogItem; };

const lazyEntryModules = import.meta.glob<CatalogModule>(
	[
		'$routes/map/data/entries/lazy/**/[!_]*.ts',
		'!**/index.ts',
		'!**/*.spec.ts',
		'!**/*.test.ts',
		'!**/_*/**'
	],
	{ eager: true }
);

const markEntryNeedsLazyHydration = (
	entry: MorivisLayerEntry,
	value: boolean
): MorivisLayerEntry => {
	entry.metaData.needsLazyHydration = value;
	return entry;
};

const staticEntries = staticCatalogItems.map((item) => item.entry);
const lazyCatalogItems = Object.values(lazyEntryModules).map((mod) => ({
	...mod.default,
	entry: markEntryNeedsLazyHydration(mod.default.entry, true)
}));
const lazyEntries = lazyCatalogItems.map((item) => item.entry);
const allEntries = [...staticEntries, ...lazyEntries];
const debugEntries = isDev ? allEntries.filter((entry) => entry.id.startsWith('!')) : [];
const hasDebugEntries = debugEntries.length > 0;

const catalogItems = [...staticCatalogItems, ...lazyCatalogItems];
const entryCatalogItems = hasDebugEntries
	? catalogItems.filter((item) => item.entry.id.startsWith('!'))
	: catalogItems;

const entryCatalogMap = new Map(entryCatalogItems.map((item) => [item.entry.id, item]));
const lazyEntryIdSet = new Set(
	entryCatalogItems.filter((item) => item.loadEntry).map((item) => item.entry.id)
);

if (hasDebugEntries) {
	console.warn('デバッグ用データエントリが読み込まれました。');
	activeLayerIdsStore.setLayers(debugEntries.map((entry) => entry.id));
}
export const entries: MorivisLayerEntry[] = entryCatalogItems
	.map((item) => item.entry)
	.sort((a, b) => a.metaData.name.localeCompare(b.metaData.name, 'ja'));

export const geoDataEntries = (() => {
	// 全てのIDを取得
	const allIds = entries.map((entry) => entry.id);

	// 重複するIDを検出
	const duplicateKeys = allIds.filter((id, index, self) => self.indexOf(id) !== index);

	// 警告を出力
	if (duplicateKeys.length > 0) {
		console.warn('idが重複してます。:', duplicateKeys);
	}

	// オブジェクトを結合
	return initData(entries);
})();

const cloneStyle = (style: MorivisLayerEntry['style']): MorivisLayerEntry['style'] =>
	JSON.parse(JSON.stringify(style)) as MorivisLayerEntry['style'];

const initialEntryStyleMap = new Map<string, MorivisLayerEntry['style']>();

export const registerInitialEntryStyle = (entry: MorivisLayerEntry) => {
	if (entry.metaData.needsLazyHydration || initialEntryStyleMap.has(entry.id)) return;
	initialEntryStyleMap.set(entry.id, cloneStyle(entry.style));
};

export const unregisterInitialEntryStyle = (entryId: string) => {
	if (!entryCatalogMap.has(entryId)) initialEntryStyleMap.delete(entryId);
};

export const getInitialEntryStyle = (entryId: string): MorivisLayerEntry['style'] | undefined => {
	const style = initialEntryStyleMap.get(entryId);
	if (!style) return undefined;
	return cloneStyle(style);
};

const catalogResolver = createCatalogResolver(entryCatalogMap, registerInitialEntryStyle);
export const findCatalogEntry = catalogResolver.find;

export const isLazyCatalogEntry = (entryId: string): boolean => {
	return lazyEntryIdSet.has(entryId);
};

export const needsLazyHydration = (entry: MorivisLayerEntry): boolean => {
	return entry.metaData.needsLazyHydration === true;
};

export const resolveMorivisLayerEntry = catalogResolver.resolve;

let searchIndex: Fuse<MorivisLayerEntry> | undefined;
const getSearchIndex = () =>
	searchIndex ??= new Fuse(geoDataEntries, {
		keys: ['metaData.name', 'metaData.tags', 'metaData.location', 'metaData.attribution'],
		threshold: 0.3,
		getFn: (obj: MorivisLayerEntry, path: string | string[]) => {
			const values = [];
			if (obj.metaData.name) values.push(encode(obj.metaData.name));
			if (typeof obj.metaData.location === 'string') {
				values.push(encode(obj.metaData.location));
			}
			if (typeof obj.metaData.attribution === 'string') {
				values.push(encode(obj.metaData.attribution));
			}
			if (obj.metaData.tags && Array.isArray(obj.metaData.tags)) {
				obj.metaData.tags.forEach((tag) => {
					values.push(encode(tag));
				});
			}
			return values;
		}
	});

// 検索欄を使うまで、索引の正規化・生成を行わない。
export const layerDataFuse = {
	search: (...args: Parameters<Fuse<MorivisLayerEntry>['search']>) =>
		getSearchIndex().search(...args)
};

// TODO カスタムデータの削除処理
export class EntryIdToTypeMap {
	private static map: Map<string, LayerType> = new Map(
		entries.map((
			geoDataEntries
		) => [geoDataEntries.id, getLayerType(geoDataEntries) ?? 'raster'])
	);

	static get(id: string): LayerType | undefined {
		return this.map.get(id);
	}

	static has(id: string): boolean {
		return this.map.has(id);
	}

	static add(id: string, type: LayerType): void {
		if (!this.map.has(id)) {
			this.map.set(id, type);
		}
	}

	static keys(): string[] {
		return Array.from(this.map.keys());
	}
}
