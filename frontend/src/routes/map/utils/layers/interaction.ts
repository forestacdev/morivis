export interface PoiLayerInteraction {
	type: 'poi';
	osmIdEncoding?: 'planetiler';
}

export interface EntryBoundsInteraction {
	type: 'entry-bounds';
	center: [number, number];
	zoom: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** スタイルの宣言からPOI操作を読み取る。未対応のID形式は推測しない。 */
export const getPoiLayerInteraction = (metadata: unknown): PoiLayerInteraction | null => {
	if (!isRecord(metadata)) return null;
	const interaction = metadata['morivis:interaction'];
	if (!isRecord(interaction) || interaction.type !== 'poi') return null;
	return {
		type: 'poi',
		osmIdEncoding: interaction.osmIdEncoding === 'planetiler' ? 'planetiler' : undefined
	};
};

/** 自動生成した範囲レイヤーの移動先。タイルで切られた地物のbboxは使用しない。 */
export const getEntryBoundsInteraction = (metadata: unknown): EntryBoundsInteraction | null => {
	if (!isRecord(metadata)) return null;
	const interaction = metadata['morivis:interaction'];
	if (!isRecord(interaction) || interaction.type !== 'entry-bounds') return null;
	const { center, zoom } = interaction;
	if (
		!Array.isArray(center) || center.length !== 2 || !center.every(Number.isFinite)
		|| Math.abs(center[0]) > 180 || Math.abs(center[1]) > 90
		|| typeof zoom !== 'number' || !Number.isFinite(zoom) || zoom < 0 || zoom > 24
	) return null;
	return { type: 'entry-bounds', center: [center[0], center[1]], zoom };
};
