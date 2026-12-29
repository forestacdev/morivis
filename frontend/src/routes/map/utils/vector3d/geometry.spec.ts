import { createGeoJson3DEntry } from '$routes/map/data/entries/model';
import { describe, expect, it } from 'vitest';
import { createTestVector } from './__fixtures__/test-vector';
import { createVectorParts, triangulatePolygon } from './geometry';

describe('3Dベクターの形状', () => {
	it('垂直面の高さを潰さず三角形にする', () => {
		const result = triangulatePolygon([[
			[1, 1, 10],
			[1.001, 1, 10],
			[1.001, 1, 30],
			[1, 1, 30],
			[1, 1, 10]
		]]);
		expect(result.positions).toHaveLength(4);
		expect(result.triangles).toHaveLength(2);
		expect(new Set(result.positions.map(p => p[2]))).toEqual(new Set([10, 30]));
	});
	it('表面のみの描画に使う三角形の向きを元のリングに揃える', () => {
		const ring = [[1, 1, 10], [2, 1, 10], [2, 2, 10], [1, 1, 10]];
		for (const source of [ring, ring.toReversed()]) {
			const { positions, triangles } = triangulatePolygon([source]);
			const [a, b, c] = triangles[0].map(i => positions[i]);
			const signedArea = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
			expect(Math.sign(signedArea)).toBe(source === ring ? 1 : -1);
		}
	});

	it('穴あき面の面積を維持し入力を変更しない', () => {
		const rings = [[[0, 0, 5], [4, 0, 5], [4, 4, 5], [0, 4, 5], [0, 0, 5]], [
			[1, 1, 5],
			[1, 3, 5],
			[3, 3, 5],
			[3, 1, 5],
			[1, 1, 5]
		]];
		const original = structuredClone(rings);
		const { positions, triangles } = triangulatePolygon(rings);
		const area = triangles.reduce((sum, ids) => {
			const [a, b, c] = ids.map(i => positions[i]);
			return sum
				+ Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
		}, 0);
		expect(area).toBeCloseTo(12);
		expect(rings).toEqual(original);
	});
	it('経緯度をタイル内座標に変換し、標高と属性を保持する', () => {
		const entry = createTestVector(), parts = createVectorParts(entry);
		const part = parts[0], position = part.geometry.getAttribute('position');
		expect((position.getX(0) / 8192 + part.tile.x) / 2 ** part.tile.z * 360 - 180).toBeCloseTo(
			1,
			6
		);
		expect(position.getZ(0)).toBe(20);
		expect(position.count).toBe(6);
		expect(part.properties).toEqual({ color: '#f00', alternate: '#0f0' });
		parts.forEach(part => part.geometry.dispose());
	});
	it('同じタイルの同色地物をまとめ、属性色の違う地物は分ける', () => {
		const entry = createTestVector();
		entry.format.data.features.push({
			...entry.format.data.features[0],
			properties: { color: '#0f0' }
		});
		let parts = createVectorParts(entry);
		expect(parts).toHaveLength(1);
		expect(parts[0].geometry.getAttribute('position').count).toBe(12);
		parts.forEach(part => part.geometry.dispose());
		entry.style.colorProperty = 'color';
		parts = createVectorParts(entry);
		expect(parts).toHaveLength(2);
		parts.forEach(part => part.geometry.dispose());
	});
	it('複合形状の点・線・面を全て変換する', () => {
		const entry = createGeoJson3DEntry(
			'test-multi',
			{
				type: 'FeatureCollection',
				features: [
					{
						type: 'Feature',
						properties: {},
						geometry: { type: 'MultiPoint', coordinates: [[1, 1, 10], [2, 2, 20]] }
					},
					{
						type: 'Feature',
						properties: {},
						geometry: {
							type: 'MultiLineString',
							coordinates: [[[1, 1, 10], [2, 2, 20]]]
						}
					},
					{
						type: 'Feature',
						properties: {},
						geometry: {
							type: 'MultiPolygon',
							coordinates: [[[[1, 1, 10], [2, 1, 10], [2, 2, 10], [1, 1, 10]]]]
						}
					}
				]
			},
			'Polygon',
			[1, 1, 2, 2]
		);
		const parts = createVectorParts(entry);
		expect(new Set(parts.map(p => p.kind))).toEqual(
			new Set(['point', 'line', 'fill', 'outline'])
		);
		expect(parts.find(p => p.kind === 'fill')!.geometry.index!.count).toBe(3);
		parts.forEach(part => part.geometry.dispose());
	});
});
