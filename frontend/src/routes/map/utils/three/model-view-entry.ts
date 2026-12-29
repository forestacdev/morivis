import type { MorivisLayerEntry } from '$routes/map/data/types';
import type { ModelViewEntry, Vector3DEntry } from '$routes/map/data/types/model';

export const isVector3DEntry = (entry: MorivisLayerEntry): entry is Vector3DEntry =>
	entry.type === 'model'
	&& (entry.format.type === 'geojson-3d' || entry.format.type === 'geoarrow');
export const isModelViewEntry = (entry: MorivisLayerEntry): entry is ModelViewEntry =>
	entry.type === 'model'
	&& (entry.style.type === 'mesh' || entry.style.type === 'gaussian-splat'
		|| isVector3DEntry(entry));
