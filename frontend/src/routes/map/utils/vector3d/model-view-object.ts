import type { Vector3DEntry } from '$routes/map/data/types/model';
import type { Mat4f32, RendererProjectionData } from 'maplibre-gl';
import { Box3, Group, Matrix4, Mesh, Vector3 } from 'three';
import { createVectorParts, type VectorPart } from './geometry';
import { createVectorMaterial, updateVectorMaterial } from './material';

const identity = new Float32Array(new Matrix4().elements) as Mat4f32;
const localProjection: RendererProjectionData = {
	mainMatrix: identity,
	fallbackMatrix: identity,
	tileMercatorCoords: [0, 0, 1, 1],
	clippingPlane: [0, 0, 0, 0],
	projectionTransition: 0,
	clipAntimeridian: false
};
const localShader = {
	variantName: 'model-view',
	define: '',
	vertexShaderPrelude: `
 uniform mat4 projectionMatrix;
 uniform mat4 modelViewMatrix;
 vec4 projectTileFor3D(vec2 xy, float height) {
  return projectionMatrix * modelViewMatrix * vec4(xy.x, height, xy.y, 1.0);
 }`
};

/** 地図用バッファとは独立した、メートル単位・Y上向きのモデルビュー用オブジェクト。 */
export const createVectorModelViewObject = (entry: Vector3DEntry) => {
	const parts = createVectorParts(entry);
	const group = new Group();
	const worldBounds = new Box3();
	const world = (part: VectorPart, position: Vector3) =>
		new Vector3(
			(part.tile.x + position.x / 8192) / 2 ** part.tile.z,
			(part.tile.y + position.y / 8192) / 2 ** part.tile.z,
			position.z
		);
	for (const part of parts) {
		for (const name of ['position', 'otherPosition']) {
			const attribute = part.geometry.getAttribute(name);
			if (!attribute) continue;
			for (let i = 0; i < attribute.count; i++) {
				worldBounds.expandByPoint(
					world(part, new Vector3().fromBufferAttribute(attribute, i))
				);
			}
		}
	}
	if (worldBounds.isEmpty()) {
		parts.forEach(part => part.geometry.dispose());
		throw new Error('モデルビューで表示できる形状がありません。');
	}
	const origin = worldBounds.getCenter(new Vector3());
	const meters = 40075016.68557849 / Math.cosh(Math.PI * (1 - 2 * origin.y));
	const meshes = parts.map(part => {
		for (const name of ['position', 'otherPosition']) {
			const attribute = part.geometry.getAttribute(name);
			if (!attribute) continue;
			for (let i = 0; i < attribute.count; i++) {
				const p = world(part, new Vector3().fromBufferAttribute(attribute, i));
				attribute.setXYZ(
					i,
					(p.x - origin.x) * meters,
					p.z - origin.z,
					(p.y - origin.y) * meters
				);
			}
			attribute.needsUpdate = true;
		}
		part.geometry.computeBoundingBox();
		const mesh = new Mesh(part.geometry, createVectorMaterial(localShader, part.kind, true));
		mesh.frustumCulled = false;
		mesh.userData.vectorProperties = part.properties;
		mesh.userData.entryId = entry.id;
		mesh.userData.vectorKind = part.kind;
		group.add(mesh);
		return mesh;
	});
	const update = (next: Vector3DEntry, width: number, height: number) => {
		group.visible = next.style.visible ?? true;
		meshes.forEach((mesh, index) => {
			const part = parts[index];
			mesh.position.y = next.style.heightOffset ?? 0;
			mesh.visible = !(part.kind === 'outline' && next.style.outline?.enabled === false);
			updateVectorMaterial(
				mesh.material,
				localProjection,
				{ ...next, style: { ...next.style, heightOffset: 0 } },
				part,
				width,
				height
			);
			mesh.material.uniforms.tileMeters.value = 1;
			mesh.material.uniformsNeedUpdate = true;
		});
	};
	const dispose = () => {
		meshes.forEach(mesh => {
			mesh.geometry.dispose();
			mesh.material.dispose();
		});
		group.clear();
	};
	update(entry, 1, 1);
	return { group, update, dispose };
};
