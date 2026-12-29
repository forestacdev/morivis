import { createPointCloudEntry } from '$routes/map/data/entries/model';
import type { PointCloudEntry } from '$routes/map/data/types/model';

export const createTestPointCloud = (
	format: Partial<PointCloudEntry['format']> = {}
): PointCloudEntry => ({
	...createPointCloudEntry('test-points', {
		positions: new Float32Array([0, 0, 10, 0.01, 0.02, 20]),
		colors: new Uint8Array([255, 0, 0, 0, 255, 0]),
		pointCount: 2,
		coordinateOrigin: [1, 1, 10]
	}, [0, 0, 2, 2]),
	id: 'test-points',
	format: {
		type: 'point-cloud',
		positions: new Float32Array([0, 0, 10, 0.01, 0.02, 20]),
		colors: new Uint8Array([255, 0, 0, 0, 255, 0]),
		pointCount: 2,
		coordinateOrigin: [1, 1, 10],
		...format
	}
});
