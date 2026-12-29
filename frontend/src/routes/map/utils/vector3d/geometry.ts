import type { Vector3DEntry } from '$routes/map/data/types/model';
import { geoArrowTableToGeoJson } from '$routes/map/utils/formats/geoarrow/geometry';
import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isHexColor } from './color';

type Position = number[];
export type VectorPart = {
	kind: 'point' | 'line' | 'outline' | 'fill';
	geometry: BufferGeometry;
	tile: { x: number; y: number; z: number; };
	properties: Record<string, unknown> | null;
};
type Geometry = { type: string; coordinates?: unknown; geometries?: Geometry[]; };
const EXTENT = 8192;

const worldPosition = (position: Position): Vector3 => {
	const [lng, lat, height = 0] = position;
	if (![lng, lat, height].every(Number.isFinite) || Math.abs(lat) > 85.0511287798066) {
		throw new Error('3Dベクターに不正な座標が含まれています');
	}
	return new Vector3(
		(lng + 180) / 360,
		(1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2,
		height
	);
};

/** 形状を含むタイルを使い、巨大な地理座標をFloat32へ直接落とさない。 */
const localize = (positions: Position[]) => {
	const world = positions.map(worldPosition);
	const min = new Vector3(Infinity, Infinity, 0), max = new Vector3(-Infinity, -Infinity, 0);
	for (const p of world) {
		min.x = Math.min(min.x, p.x);
		min.y = Math.min(min.y, p.y);
		max.x = Math.max(max.x, p.x);
		max.y = Math.max(max.y, p.y);
	}
	let z = 12;
	while (
		z > 0
		&& (Math.floor(min.x * 2 ** z) !== Math.floor(max.x * 2 ** z)
			|| Math.floor(min.y * 2 ** z) !== Math.floor(max.y * 2 ** z))
	) z--;
	const count = 2 ** z;
	const x = Math.max(0, Math.min(count - 1, Math.floor(min.x * count)));
	const y = Math.max(0, Math.min(count - 1, Math.floor(min.y * count)));
	return {
		tile: { x, y, z },
		positions: world.map(p =>
			new Vector3((p.x * count - x) * EXTENT, (p.y * count - y) * EXTENT, p.z)
		)
	};
};

/** 標高のある垂直面も、面法線に対して最も面積が大きい平面へ投影して三角形化する。 */
export const triangulatePolygon = (rings: Position[][]) => {
	const cleaned = rings.map(ring => {
		const copy = ring.slice();
		if (copy.length > 1 && copy[0].every((v, i) => v === copy[copy.length - 1][i])) copy.pop();
		return copy;
	}).filter(ring => ring.length >= 3);
	if (!cleaned.length) return { positions: [] as Position[], triangles: [] as number[][] };
	// 単位をメートルに揃えないと、経緯度と高さの大小で投影面を誤る。
	const anchor = worldPosition(cleaned[0][0]);
	const scale = 40075016.68557849 * Math.cos(cleaned[0][0][1] * Math.PI / 180);
	const metric = cleaned.map(ring =>
		ring.map(position => {
			const p = worldPosition(position);
			return new Vector3((p.x - anchor.x) * scale, (p.y - anchor.y) * scale, p.z - anchor.z);
		})
	);
	const normal = new Vector3();
	const outer = metric[0];
	for (let i = 0; i < outer.length; i++) {
		const a = outer[i], b = outer[(i + 1) % outer.length];
		normal.x += (a.y - b.y) * (a.z + b.z);
		normal.y += (a.z - b.z) * (a.x + b.x);
		normal.z += (a.x - b.x) * (a.y + b.y);
	}
	const axis = Math.abs(normal.x) > Math.abs(normal.y) && Math.abs(normal.x) > Math.abs(normal.z)
		? 0
		: Math.abs(normal.y) > Math.abs(normal.z)
		? 1
		: 2;
	const project = (p: Vector3) =>
		axis === 0
			? new Vector2(p.y, p.z)
			: axis === 1
			? new Vector2(p.x, p.z)
			: new Vector2(p.x, p.y);
	const flatMetric = metric.flat();
	const triangles = ShapeUtils.triangulateShape(
		metric[0].map(project),
		metric.slice(1).map(ring => ring.map(project))
	);
	for (const triangle of triangles) {
		const [a, b, c] = triangle.map(index => flatMetric[index]);
		const triangleNormal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a));
		if (triangleNormal.dot(normal) < 0) [triangle[1], triangle[2]] = [triangle[2], triangle[1]];
	}
	return { positions: cleaned.flat(), triangles };
};

export const createVectorParts = (entry: Vector3DEntry): VectorPart[] => {
	const data = entry.format.type === 'geoarrow'
		? geoArrowTableToGeoJson(entry.format.table, entry.format.geometryType, true)
		: entry.format.data;
	const parts: VectorPart[] = [];
	const add = (
		kind: VectorPart['kind'],
		positions: Position[],
		properties: VectorPart['properties'],
		indices?: number[]
	) => {
		if (!positions.length) return;
		const frame = localize(positions);
		const geometry = new BufferGeometry();
		if (kind === 'fill') {
			geometry.setAttribute(
				'position',
				new Float32BufferAttribute(frame.positions.flatMap(p => p.toArray()), 3)
			);
			geometry.setIndex(indices!);
		} else {
			const vertices: number[] = [], others: number[] = [], corners: number[] = [];
			const base = [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1];
			const count = kind === 'point' ? frame.positions.length : frame.positions.length - 1;
			for (let i = 0; i < count; i++) {
				for (let corner = 0; corner < 6; corner++) {
					vertices.push(...frame.positions[i].toArray());
					others.push(...frame.positions[kind === 'point' ? i : i + 1].toArray());
					corners.push(base[corner * 2], base[corner * 2 + 1]);
				}
			}
			geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
			geometry.setAttribute('otherPosition', new Float32BufferAttribute(others, 3));
			geometry.setAttribute('corner', new Float32BufferAttribute(corners, 2));
		}
		parts.push({ kind, geometry, tile: frame.tile, properties });
	};
	const visit = (geometry: Geometry, properties: VectorPart['properties']) => {
		const coordinates = geometry.coordinates;
		switch (geometry.type) {
			case 'Point':
				add('point', [coordinates as Position], properties);
				break;
			case 'MultiPoint':
				add('point', coordinates as Position[], properties);
				break;
			case 'LineString':
				add('line', coordinates as Position[], properties);
				break;
			case 'MultiLineString':
				for (const line of coordinates as Position[][]) add('line', line, properties);
				break;
			case 'Polygon': {
				const rings = coordinates as Position[][];
				const { positions, triangles } = triangulatePolygon(rings);
				if (triangles.length) add('fill', positions, properties, triangles.flat());
				for (const ring of rings) add('outline', ring, properties);
				break;
			}
			case 'MultiPolygon':
				for (const polygon of coordinates as Position[][][]) {
					visit({ type: 'Polygon', coordinates: polygon }, properties);
				}
				break;
			case 'GeometryCollection':
				for (const child of geometry.geometries ?? []) visit(child, properties);
				break;
		}
	};
	try {
		for (const feature of data.features) {
			if (feature.geometry) visit(feature.geometry, feature.properties);
		}
		// 同じタイル・形状・属性色をまとめ、大量の点や建物を地物ごとにdrawしない。
		const groups = new Map<string, VectorPart[][]>();
		for (const part of parts) {
			const value = entry.style.colorProperty
				? part.properties?.[entry.style.colorProperty]
				: undefined;
			const key = `${part.kind}:${part.tile.z}/${part.tile.x}/${part.tile.y}:${
				isHexColor(value) ? value.toLowerCase() : ''
			}`;
			const batches = groups.get(key) ?? [[]];
			let batch = batches[batches.length - 1];
			if (batch.length >= 512) {
				batch = [];
				batches.push(batch);
			}
			batch.push(part);
			groups.set(key, batches);
		}
		return Array.from(groups.values()).flatMap(batches =>
			batches.map(batch => {
				if (batch.length === 1) return batch[0];
				const geometry = mergeGeometries(batch.map(part => part.geometry));
				if (!geometry) throw new Error('3Dベクターの描画バッファを結合できませんでした');
				for (const part of batch) part.geometry.dispose();
				return { ...batch[0], geometry };
			})
		);
	} catch (error) {
		for (const part of parts) part.geometry.dispose();
		throw error;
	}
};
