import { createGeoJson3DEntry } from '$routes/map/data/entries/model';

export const createTestVector = () =>
	createGeoJson3DEntry(
		'test-vector',
		{
			type: 'FeatureCollection',
			features: [{
				type: 'Feature',
				properties: { color: '#f00', alternate: '#0f0' },
				geometry: { type: 'Point', coordinates: [1, 1, 20] }
			}]
		},
		'Point',
		[1, 1, 1, 1]
	);
