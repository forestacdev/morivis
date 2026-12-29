import { DEFAULT_MESH_SHADING } from '$routes/map/data/types/model';
import type { Mat4f32, RendererProjectionData } from 'maplibre-gl';
import { DoubleSide, FrontSide, Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { createTestVector } from './__fixtures__/test-vector';
import { createVectorParts } from './geometry';
import { createVectorMaterial, getVectorPartColor, updateVectorMaterial } from './material';

const projection: RendererProjectionData = {
	mainMatrix: new Float32Array(new Matrix4().elements) as Mat4f32,
	fallbackMatrix: new Float32Array(new Matrix4().elements) as Mat4f32,
	tileMercatorCoords: [0, 0, 1, 1],
	clippingPlane: [0, 0, 1, 0],
	projectionTransition: 1,
	clipAntimeridian: false
};
const shader = { variantName: 'globe', define: '#define GLOBE', vertexShaderPrelude: '' };

describe('3Dベクターのマテリアル設定', () => {
	it('陰影・描画面・地中表示・高さ補正を反映し、無効化時は元に戻す', () => {
		const entry = createTestVector();
		entry.format.geometryType = 'Polygon';
		const [part] = createVectorParts(entry);
		part.kind = 'fill';
		const material = createVectorMaterial(shader, 'fill');
		entry.style.shading = {
			...DEFAULT_MESH_SHADING,
			enabled: true,
			ambientStrength: 0.4,
			shadeStrength: 0.9,
			azimuthDeg: 0,
			elevationDeg: 90
		};
		entry.style.showThroughTerrain = true;
		entry.style.heightOffset = 15;
		updateVectorMaterial(material, projection, entry, part, 800, 600);
		expect(material.uniforms.ambientStrength.value).toBe(0.4);
		expect(material.uniforms.shadeStrength.value).toBe(0.9);
		expect(material.uniforms.lightDirection.value.y).toBeCloseTo(1);
		expect(material.uniforms.tileMeters.value).toBeGreaterThan(0);
		expect(material.uniforms.heightOffset.value).toBe(15);
		expect(part.geometry.getAttribute('position').getZ(0)).toBe(20);
		expect(material.side).toBe(FrontSide);
		expect(material.depthTest).toBe(false);
		entry.style.shading.enabled = false;
		entry.style.faceSide = 'double';
		entry.style.showThroughTerrain = false;
		entry.style.heightOffset = 0;
		updateVectorMaterial(material, projection, entry, part, 800, 600);
		expect(material.uniforms.ambientStrength.value).toBe(1);
		expect(material.uniforms.shadeStrength.value).toBe(0);
		expect(material.side).toBe(DoubleSide);
		expect(material.depthTest).toBe(true);
		expect(material.uniforms.heightOffset.value).toBe(0);
		material.dispose();
		part.geometry.dispose();
	});
	it('境界線の色・太さを指定でき、通常の線や属性色には影響しない', () => {
		const entry = createTestVector();
		entry.style.colorProperty = 'color';
		entry.style.outline = { enabled: true, color: '#123456', width: 3 };
		entry.style.wireframe = true;
		entry.style.shading = { ...DEFAULT_MESH_SHADING, enabled: true };
		const [part] = createVectorParts(entry);
		part.kind = 'outline';
		const material = createVectorMaterial(shader, 'outline');
		updateVectorMaterial(material, projection, entry, part, 800, 600);
		expect(getVectorPartColor(entry, part)).toEqual([18, 52, 86, 220]);
		expect(material.uniforms.pointSize.value).toBe(3);
		expect(material.uniforms.shadeStrength.value).toBe(0);
		expect(material.wireframe).toBe(false);
		part.kind = 'line';
		expect(getVectorPartColor(entry, part)).toEqual([255, 0, 0, 220]);
		material.dispose();
		part.geometry.dispose();
	});
});
