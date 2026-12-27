import type { MorivisLayerEntry } from '$routes/map/data/types';

/** 一覧の fallback を詳細で置換し、復元済み entry の編集内容は保持する。 */
export const mergeResolvedLayerEntry = (
	current: MorivisLayerEntry,
	resolved: MorivisLayerEntry
): MorivisLayerEntry => {
	if (current.id !== resolved.id || current.type !== resolved.type) return resolved;
	const pending = current.metaData.needsLazyHydration === true;
	const state = pending
		? ('state' in resolved ? resolved.state : undefined)
		: ('state' in current ? current.state : undefined);
	return {
		...resolved,
		style: pending
			? { ...resolved.style, visible: current.style.visible, opacity: current.style.opacity }
			: current.style,
		interaction: pending ? resolved.interaction : current.interaction,
		...(state ? { state } : {})
	} as MorivisLayerEntry;
};
