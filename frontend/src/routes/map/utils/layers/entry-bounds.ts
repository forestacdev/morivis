import { WEB_MERCATOR_JAPAN_BOUNDS } from '$routes/map/data/entries/_meta_data/_bounds';
import type { MorivisLayerEntry } from '$routes/map/data/types';
import { type BBox, bboxToPolygonCoordinates } from '$routes/map/utils/map/bbox';
import type { LayerSpecification, SourceSpecification } from '$routes/map/utils/maplibre';
import { createBaseLayerItem } from './base-item';
import { createMorivisLayerMetadata } from './id';
import type { EntryBoundsInteraction } from './interaction';

/** データ本体の表示開始ズーム未満で、metadataの矩形範囲を表示する。 */
export const createEntryBoundsStyle = (entries: MorivisLayerEntry[]) => {
	const sources: Record<string, SourceSpecification> = {};
	const layers: LayerSpecification[] = [];
	// 同じデータが通常表示とプレビューの両方にあれば、後者を採用する。
	const uniqueEntries = new Map(entries.map(entry => [entry.id, entry]));
	for (const entry of [...uniqueEntries.values()].reverse()) {
		if (!entry.style.visible) continue;
		if ('auxiliaryLayers' in entry && entry.auxiliaryLayers) continue;
		const { minzoom } = createBaseLayerItem(entry);
		const { bounds } = entry.metaData;
		if (
			!Number.isFinite(minzoom) || minzoom <= 0 || minzoom > 24
			|| !bounds || bounds.length !== 4 || !bounds.every(Number.isFinite)
		) continue;
		if (bounds.every((value, index) => value === WEB_MERCATOR_JAPAN_BOUNDS[index])) continue;
		const [west, south, east, north] = bounds;
		if (
			west === east || south >= north || south < -90 || north > 90
			|| west < -180 || west > 180 || east < -180 || east > 180
		) continue;
		// 日付変更線をまたぐ範囲は、地球を横断する矩形にしない。
		const boxes: BBox[] = west > east
			? [[west, south, 180, north], [-180, south, east, north]]
			: [bounds];
		const source = `@entry-bounds:${entry.id}`;
		sources[source] = {
			type: 'geojson',
			data: {
				type: 'FeatureCollection',
				features: boxes.map(box => ({
					type: 'Feature',
					properties: { entryId: entry.id, name: entry.metaData.name },
					geometry: { type: 'Polygon', coordinates: bboxToPolygonCoordinates(box) }
				}))
			}
		};
		const centerLng = (west + (west > east ? east + 360 : east)) / 2;
		const interaction: EntryBoundsInteraction = {
			type: 'entry-bounds',
			center: [centerLng > 180 ? centerLng - 360 : centerLng, (south + north) / 2],
			zoom: Math.min(24, Math.max(minzoom, entry.metaData.minZoom) + 0.5)
		};
		const base = {
			source,
			minzoom: 0,
			maxzoom: minzoom,
			metadata: createMorivisLayerMetadata(entry.id, 'auxiliary', {
				'morivis:interaction': interaction
			})
		};
		const opacity = entry.style.opacity ?? 1;
		layers.push(
			{
				...base,
				id: `${source}:fill`,
				type: 'fill',
				paint: {
					'fill-color': '#38bdf8',
					'fill-opacity': 0.12 * opacity,
					'fill-antialias': false
				}
			},
			{
				...base,
				id: `${source}:line`,
				type: 'line',
				paint: {
					'line-color': '#38bdf8',
					'line-width': 1.5,
					'line-opacity': 0.9 * opacity,
					'line-dasharray': [3, 2]
				}
			}
		);
	}
	return { sources, layers };
};
