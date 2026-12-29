import { GeoJsonLayer } from '@deck.gl/layers';
import {
	GeoArrowPathLayer,
	GeoArrowPolygonLayer,
	GeoArrowScatterplotLayer
} from '@geoarrow/deck.gl-layers';
import { createGeoJsonColorAccessors, hexToRgba } from './geojson-color';

import type { DeckVectorEntry, GeoArrowEntry, GeoJson3DEntry } from '$routes/map/data/types/model';

const isGeoArrowEntry = (dataEntry: DeckVectorEntry): dataEntry is GeoArrowEntry =>
	dataEntry.format.type === 'geoarrow';

const createGeoArrowLayer = (dataEntry: GeoArrowEntry) =>
	dataEntry.format.geometryType === 'Point'
		? new GeoArrowScatterplotLayer({
			id: `geoarrow-layer-${dataEntry.id}`,
			data: dataEntry.format.table,
			pickable: dataEntry.interaction.clickable,
			opacity: dataEntry.style.opacity,
			visible: dataEntry.style.visible ?? true,
			filled: true,
			stroked: true,
			radiusMinPixels: 4,
			lineWidthMinPixels: 1,
			getFillColor: hexToRgba(dataEntry.style.color, 180),
			getLineColor: hexToRgba(dataEntry.style.color, 220),
			parameters: { depthTest: false },
			beforeId: 'deck-reference-layer'
		})
		: dataEntry.format.geometryType === 'LineString'
		? new GeoArrowPathLayer({
			id: `geoarrow-layer-${dataEntry.id}`,
			data: dataEntry.format.table,
			pickable: dataEntry.interaction.clickable,
			opacity: dataEntry.style.opacity,
			visible: dataEntry.style.visible ?? true,
			widthMinPixels: 2,
			getColor: hexToRgba(dataEntry.style.color, 220),
			parameters: { depthTest: false },
			beforeId: 'deck-reference-layer'
		})
		: new GeoArrowPolygonLayer({
			id: `geoarrow-layer-${dataEntry.id}`,
			data: dataEntry.format.table,
			pickable: dataEntry.interaction.clickable,
			opacity: dataEntry.style.opacity,
			visible: dataEntry.style.visible ?? true,
			filled: true,
			stroked: true,
			lineWidthMinPixels: 2,
			getFillColor: hexToRgba(dataEntry.style.color, 96),
			getLineColor: hexToRgba(dataEntry.style.color, 220),
			parameters: { depthTest: false },
			beforeId: 'deck-reference-layer'
		});

const createGeoJson3DLayer = (dataEntry: GeoJson3DEntry) =>
	new GeoJsonLayer({
		id: `geojson-3d-layer-${dataEntry.id}`,
		data: dataEntry.format.data,
		pickable: dataEntry.interaction.clickable,
		opacity: dataEntry.style.opacity,
		visible: dataEntry.style.visible ?? true,
		pointType: 'circle',
		stroked: true,
		filled: true,
		extruded: false,
		_full3d: true,
		lineWidthMinPixels: dataEntry.format.geometryType === 'LineString' ? 2 : 1,
		pointRadiusMinPixels: 4,
		...createGeoJsonColorAccessors(dataEntry.style),
		parameters: { depthTest: dataEntry.format.geometryType === 'Polygon' },
		beforeId: 'deck-reference-layer'
	});

export const createDeckVectorLayer = (dataEntry: DeckVectorEntry) => {
	if (isGeoArrowEntry(dataEntry)) {
		return createGeoArrowLayer(dataEntry);
	}

	return createGeoJson3DLayer(dataEntry);
};

export const createDeckOverlay = async (deckVectorEntries: DeckVectorEntry[] = []) =>
	deckVectorEntries.map(entry => createDeckVectorLayer(entry));
