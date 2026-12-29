import { MercatorCoordinate } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { createTestPointCloud } from './__fixtures__/test-point-cloud';
import { createPointCloudChunks } from './geometry';

describe('アップロード点群のタイル内座標', () => {
	it('原点の標高とメートル差分を保持し、センチメートル差をつぶさない', () => {
		const entry = createTestPointCloud();
		const [chunk] = createPointCloudChunks(entry.format);
		const positions = chunk.geometry.getAttribute('pointPosition');
		const worldX = (chunk.tile.x + positions.getX(0) / 8192) / 2 ** chunk.tile.z;
		const worldY = (chunk.tile.y + positions.getY(0) / 8192) / 2 ** chunk.tile.z;
		const expected = MercatorCoordinate.fromLngLat([1, 1]);
		expect(worldX).toBeCloseTo(expected.x, 10);
		expect(worldY).toBeCloseTo(expected.y, 10);
		expect([positions.getZ(0), positions.getZ(1)]).toEqual([20, 30]);
		const metresPerTileUnit = 40.03e6 * Math.cos(Math.PI / 180) / (8192 * 2 ** chunk.tile.z);
		expect((positions.getX(1) - positions.getX(0)) * metresPerTileUnit).toBeCloseTo(0.01, 3);
		expect((positions.getY(0) - positions.getY(1)) * metresPerTileUnit).toBeCloseTo(0.02, 3);
		expect(Array.from(entry.format.positions!)).toEqual([
			0,
			0,
			10,
			Math.fround(0.01),
			Math.fround(0.02),
			20
		]);
	});

	it('原点なしの経緯度入力を複数チャンクへ分け、点数と絶対標高を保つ', () => {
		const entry = createTestPointCloud({
			coordinateOrigin: undefined,
			positions: new Float32Array([-1, -1, -5, 1, 1, 40])
		});
		const chunks = createPointCloudChunks(entry.format);
		expect(chunks).toHaveLength(2);
		expect(chunks.reduce((count, chunk) => count + chunk.geometry.instanceCount, 0)).toBe(2);
		for (const [index, chunk] of chunks.entries()) {
			const attribute = chunk.geometry.getAttribute('pointPosition');
			const expected = MercatorCoordinate.fromLngLat(index === 0 ? [-1, -1] : [1, 1]);
			expect((chunk.tile.x + attribute.getX(0) / 8192) / 2 ** chunk.tile.z).toBeCloseTo(
				expected.x,
				10
			);
			expect((chunk.tile.y + attribute.getY(0) / 8192) / 2 ** chunk.tile.z).toBeCloseTo(
				expected.y,
				10
			);
			expect(attribute.getZ(0)).toBe(index === 0 ? -5 : 40);
		}
	});

	it.each([
		{ colors: undefined, expected: [255, 255, 255, 255, 255, 255, 255, 255] },
		{ colors: new Uint8Array([1, 2, 3, 4, 5, 6]), expected: [1, 2, 3, 255, 4, 5, 6, 255] },
		{ colors: new Uint8Array([1, 2, 3, 0, 4, 5, 6, 128]), expected: [1, 2, 3, 0, 4, 5, 6, 128] }
	])('色なし・RGB・RGBAを保持する ($expected)', ({ colors, expected }) => {
		const [chunk] = createPointCloudChunks(createTestPointCloud({ colors }).format);
		const attribute = chunk.geometry.getAttribute('pointColor');
		expect(Array.from(attribute.array)).toEqual(expected);
		expect(attribute.normalized).toBe(true);
	});

	it('無効な入力をGPU資源の作成前に拒否し、空入力は空で返す', () => {
		expect(
			createPointCloudChunks(
				createTestPointCloud({ pointCount: 0, positions: new Float32Array() }).format
			)
		).toEqual([]);
		expect(() => createPointCloudChunks(createTestPointCloud({ pointCount: 3 }).format))
			.toThrow('点数');
		expect(() =>
			createPointCloudChunks(createTestPointCloud({ colors: new Uint8Array(2) }).format)
		).toThrow('RGB');
		expect(() =>
			createPointCloudChunks(
				createTestPointCloud({ positions: new Float32Array([NaN, 0, 0, 0, 0, 0]) }).format
			)
		).toThrow('座標');
	});
});
