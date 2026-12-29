import { createGeoJson3DEntry } from '$routes/map/data/entries/model';
import { DEFAULT_MESH_SHADING } from '$routes/map/data/types/model';
import { Box3, FrontSide, Mesh, type RawShaderMaterial, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createVectorModelViewObject } from './model-view-object';

export const createTestSurface = () =>
	createGeoJson3DEntry(
		'test-surface',
		{
			type: 'FeatureCollection',
			features: [{
				type: 'Feature',
				properties: { color: '#f00' },
				geometry: {
					type: 'Polygon',
					coordinates: [[[1, 1, 10], [1.001, 1, 10], [1.001, 1.001, 30], [1, 1, 10]]]
				}
			}]
		},
		'Polygon',
		[1, 1, 1.001, 1.001]
	);

describe('3Dベクターのモデルビュー用オブジェクト', () => {
	it('経緯度と標高をY上向きのローカルメートル座標にし、元データを保つ', () => {
		const entry = createTestSurface(), original = structuredClone(entry.format.data);
		const object = createVectorModelViewObject(entry);
		const box = new Box3().setFromObject(object.group), size = box.getSize(new Vector3());
		expect(size.y).toBeCloseTo(20);
		expect(size.x).toBeGreaterThan(100);
		expect(size.x).toBeLessThan(120);
		expect(size.z).toBeGreaterThan(100);
		expect(size.z).toBeLessThan(120);
		expect(box.getCenter(new Vector3()).length()).toBeCloseTo(0);
		expect(entry.format.data).toEqual(original);
		const mesh = object.group.children[0] as Mesh;
		expect((mesh.material as RawShaderMaterial).side).toBe(FrontSide);
		object.dispose();
	});
	it('陰影・属性色・境界線・高さ補正を更新し、閉じると資源を解放する', () => {
		const entry = createTestSurface();
		entry.style.colorProperty = 'color';
		const object = createVectorModelViewObject(entry);
		const fill = object.group.children[0] as Mesh, outline = object.group.children[1] as Mesh;
		const material = fill.material as RawShaderMaterial;
		const release = vi.spyOn(fill.geometry, 'dispose'),
			releaseMaterial = vi.spyOn(material, 'dispose');
		entry.style.heightOffset = 25;
		entry.style.outline = { enabled: false };
		entry.style.shading = { ...DEFAULT_MESH_SHADING, enabled: true, shadeStrength: 0.6 };
		object.update(entry, 800, 600);
		expect(fill.position.y).toBe(25);
		expect(material.uniforms.heightOffset.value).toBe(0);
		expect(material.uniforms.rgba.value.x).toBe(1);
		expect(material.uniforms.shadeStrength.value).toBe(0.6);
		expect(material.uniforms.viewport.value.toArray()).toEqual([800, 600]);
		expect(outline.visible).toBe(false);
		object.dispose();
		expect(release).toHaveBeenCalledOnce();
		expect(releaseMaterial).toHaveBeenCalledOnce();
	});
	it('空データはモデルビューを作らずエラーにする', () => {
		const entry = createTestSurface();
		entry.format.data.features = [];
		expect(() => createVectorModelViewObject(entry)).toThrow('形状がありません');
	});
});
