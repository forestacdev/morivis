import type { MorivisLayerEntry, MorivisLayerEntryCatalogItem } from '$routes/map/data/types';

export const createCatalogResolver = (
	items: ReadonlyMap<string, MorivisLayerEntryCatalogItem>,
	onResolve: (entry: MorivisLayerEntry) => void
) => {
	const resolved = new Map<string, MorivisLayerEntry>();
	const inflight = new Map<string, Promise<MorivisLayerEntry>>();
	const resolve = async (id: string): Promise<MorivisLayerEntry | null> => {
		const item = items.get(id);
		if (!item) return null;
		if (!item.loadEntry) return item.entry;
		const cached = resolved.get(id);
		if (cached) return cached;
		const pending = inflight.get(id);
		if (pending) return pending;
		const promise = Promise.resolve().then(item.loadEntry).then((entry) => {
			if (entry.id !== id) throw new Error(`Catalog entry ID mismatch: ${id}`);
			// 先に開いたレイヤーの編集で、後から import する共通スタイルを汚さない。
			const editableEntry = {
				...entry,
				metaData: { ...entry.metaData, needsLazyHydration: false },
				style: { ...JSON.parse(JSON.stringify(entry.style)), visible: true }
			} as MorivisLayerEntry;
			onResolve(editableEntry);
			resolved.set(id, editableEntry);
			return editableEntry;
		}).finally(() => inflight.delete(id));
		inflight.set(id, promise);
		return promise;
	};
	return {
		resolve,
		find: (id: string) => resolved.get(id) ?? items.get(id)?.entry
	};
};
