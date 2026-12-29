import type { PointCloudEntry } from '$routes/map/data/types/model';
import {
	Float32BufferAttribute,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Vector3
} from 'three';

const ZOOM = 12;
const TILE_COUNT = 2 ** ZOOM;
const EXTENT = 8192;
const MAX_LATITUDE = 85.0511287798066;
// 既存のMETER_OFFSETS入力と同じ距離換算（deck.gl / math.gl）。
const OFFSET_EARTH_CIRCUMFERENCE = 40.03e6;
const mercatorY = (latitude: number) =>
	(1 - Math.log(Math.tan(Math.PI / 4 + latitude * Math.PI / 360)) / Math.PI) / 2;

export interface PointCloudChunk {
	tile: { x: number; y: number; z: number; };
	geometry: InstancedBufferGeometry;
}

/** 地理座標を小さなタイル内座標へ変換し、近接ズームでもFloat32の精度を保つ。 */
export const createPointCloudChunks = (format: PointCloudEntry['format']): PointCloudChunk[] => {
	const { positions, colors, pointCount, coordinateOrigin: origin } = format;
	if (!positions || pointCount === 0) return [];
	if (!Number.isInteger(pointCount) || pointCount < 0 || positions.length !== pointCount * 3) {
		throw new Error('点群の座標数が点数と一致しません');
	}
	const colorChannels = colors ? colors.length / pointCount : 0;
	if (colors && colorChannels !== 3 && colorChannels !== 4) {
		throw new Error('点群の色はRGBまたはRGBAで指定してください');
	}
	if (origin && (!origin.every(Number.isFinite) || Math.abs(origin[1]) > MAX_LATITUDE)) {
		throw new Error('点群の地理座標原点が不正です');
	}
	const originX = origin ? (origin[0] + 180) / 360 : 0;
	const originY = origin ? mercatorY(origin[1]) : 0;
	const meterScale = origin
		? 1 / (OFFSET_EARTH_CIRCUMFERENCE * Math.cos(origin[1] * Math.PI / 180))
		: 0;
	const readPosition = (index: number, target: Vector3) => {
		const offset = index * 3;
		const x = positions[offset], y = positions[offset + 1], z = positions[offset + 2];
		if (![x, y, z].every(Number.isFinite) || (!origin && Math.abs(y) > MAX_LATITUDE)) {
			throw new Error('点群に不正な座標が含まれています');
		}
		const worldX = origin ? originX + x * meterScale : (x + 180) / 360;
		return target.set(
			((worldX % 1) + 1) % 1,
			origin ? originY - y * meterScale : mercatorY(y),
			z + (origin?.[2] ?? 0)
		);
	};
	const tileCoordinate = (value: number) =>
		Math.max(0, Math.min(TILE_COUNT - 1, Math.floor(value * TILE_COUNT)));
	const counts = new Map<number, number>();
	const point = new Vector3();
	for (let i = 0; i < pointCount; i++) {
		readPosition(i, point);
		const key = tileCoordinate(point.y) * TILE_COUNT + tileCoordinate(point.x);
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	const chunks = new Map<
		number,
		PointCloudChunk & { offset: number; positions: Float32Array; colors: Uint8Array; }
	>();
	for (const [key, count] of counts) {
		const geometry = new InstancedBufferGeometry();
		geometry.setAttribute(
			'position',
			new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)
		);
		geometry.setIndex([0, 1, 2, 2, 1, 3]);
		const chunkPositions = new Float32Array(count * 3);
		const chunkColors = new Uint8Array(count * 4);
		geometry.setAttribute('pointPosition', new InstancedBufferAttribute(chunkPositions, 3));
		geometry.setAttribute('pointColor', new InstancedBufferAttribute(chunkColors, 4, true));
		geometry.instanceCount = count;
		chunks.set(key, {
			tile: { x: key % TILE_COUNT, y: Math.floor(key / TILE_COUNT), z: ZOOM },
			geometry,
			offset: 0,
			positions: chunkPositions,
			colors: chunkColors
		});
	}
	for (let i = 0; i < pointCount; i++) {
		readPosition(i, point);
		const chunk = chunks.get(tileCoordinate(point.y) * TILE_COUNT + tileCoordinate(point.x))!;
		const offset = chunk.offset++;
		chunk.positions.set([
			(point.x * TILE_COUNT - chunk.tile.x) * EXTENT,
			(point.y * TILE_COUNT - chunk.tile.y) * EXTENT,
			point.z
		], offset * 3);
		for (let channel = 0; channel < 4; channel++) {
			chunk.colors[offset * 4 + channel] = colors && channel < colorChannels
				? colors[i * colorChannels + channel]
				: 255;
		}
	}
	return Array.from(chunks.values(), ({ tile, geometry }) => ({ tile, geometry }));
};
