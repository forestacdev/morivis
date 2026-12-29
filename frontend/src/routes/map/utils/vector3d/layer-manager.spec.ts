import { createGeoJson3DEntry } from '$routes/map/data/entries/model';
import type { CustomRenderMethodInput, Map as MapLibreMap, Mat4f32 } from 'maplibre-gl';
import { Matrix4, type Mesh, type RawShaderMaterial, type Scene } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestVector } from './__fixtures__/test-vector';
import { Vector3DLayerManager } from './layer-manager';

const mocks = vi.hoisted(() => ({ render: vi.fn(), dispose: vi.fn(), resetState: vi.fn() }));
vi.mock('three', async importOriginal => ({
	...await importOriginal<typeof import('three')>(),
	WebGLRenderer: class {
		autoClear = true;
		render = mocks.render;
		dispose = mocks.dispose;
		resetState = mocks.resetState;
	}
}));

const matrixArray = (matrix: Matrix4) => new Float32Array(matrix.elements) as Mat4f32;

const setup = () => {
	const manager = new Vector3DLayerManager();
	const layer = manager.createLayer();
	const map = {
		getCanvas: () => ({ width: 1600, height: 1200, clientWidth: 800, clientHeight: 600 }),
		getCenter: () => ({ lng: 1 }),
		triggerRepaint: vi.fn()
	} as unknown as MapLibreMap;
	const gl = {} as WebGL2RenderingContext;
	const args = {
		shaderData: { variantName: 'mercator', define: '', vertexShaderPrelude: '' },
		getProjectionData: vi.fn(() => ({
			mainMatrix: matrixArray(new Matrix4().makeTranslation(1, 2, 3)),
			fallbackMatrix: matrixArray(new Matrix4().makeScale(2, 3, 4)),
			tileMercatorCoords: [0.5, 0.5, 0.01, 0.01],
			clippingPlane: [0, 0, 1, -0.5],
			projectionTransition: 0,
			clipAntimeridian: false
		}))
	} as unknown as CustomRenderMethodInput;
	const draw = () => layer.render(gl, args);
	const mesh = () => (mocks.render.mock.lastCall![0] as Scene).children[0] as Mesh;
	return { manager, layer, map, gl, args, draw, mesh };
};
afterEach(() => vi.clearAllMocks());

describe('Three.jsベクターruntime', () => {
	it('投影切替・地形による行列更新を毎フレーム反映し、標高は変えない', () => {
		const s = setup();
		s.manager.setEntries([createTestVector()]);
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		const geometry = s.mesh().geometry;
		const mercator = s.mesh().material as RawShaderMaterial;
		expect(mercator.uniforms.viewport.value.toArray()).toEqual([800, 600]);
		expect(mercator.uniforms.u_projection_matrix.value.elements).toEqual(
			Array.from(s.args.getProjectionData({ tileID: null }).mainMatrix)
		);
		expect(mercator.depthTest).toBe(false);
		expect(mercator.depthWrite).toBe(false);
		expect(s.layer.renderingMode).toBe('3d');
		const projection = s.args.getProjectionData({ tileID: null });
		projection.projectionTransition = 0.5;
		projection.mainMatrix = matrixArray(new Matrix4().makeTranslation(4, 5, 6));
		vi.mocked(s.args.getProjectionData).mockReturnValue(projection);
		s.args.shaderData = {
			variantName: 'globe',
			define: '#define GLOBE',
			vertexShaderPrelude: ''
		};
		s.draw();
		const globe = s.mesh().material as RawShaderMaterial;
		expect(globe).not.toBe(mercator);
		expect(globe.uniforms.u_projection_transition.value).toBe(0.5);
		expect(globe.uniforms.u_projection_matrix.value.elements).toEqual(
			Array.from(projection.mainMatrix)
		);
		expect(globe.uniforms.u_projection_fallback_matrix.value.elements).toEqual(
			Array.from(projection.fallbackMatrix)
		);
		expect(s.mesh().geometry).toBe(geometry);
		expect(geometry.getAttribute('position').getZ(0)).toBe(20);
		expect(s.args.getProjectionData).toHaveBeenLastCalledWith({
			tileID: { canonical: expect.objectContaining({ z: 12 }), wrap: expect.closeTo(0) },
			applyGlobeMatrix: true
		});
		s.manager.dispose();
	});

	it('スタイル変更ではバッファを再作成せず、非表示・再表示・RGBAを維持する', () => {
		const s = setup(), entry = createTestVector();
		s.manager.setEntries([entry]);
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		const geometry = s.mesh().geometry;
		entry.style.opacity = 0.3;
		entry.style.color = '#123456';
		s.manager.setEntries([entry]);
		s.draw();
		expect(s.mesh().geometry).toBe(geometry);
		const material = s.mesh().material as RawShaderMaterial;
		expect(material.uniforms.opacity.value).toBe(0.3);
		expect(material.uniforms.rgba.value.toArray()).toEqual([
			18 / 255,
			52 / 255,
			86 / 255,
			180 / 255
		]);
		entry.style.visible = false;
		s.manager.setEntries([entry]);
		mocks.render.mockClear();
		s.draw();
		expect(mocks.render).not.toHaveBeenCalled();
		entry.style.visible = true;
		s.manager.setEntries([entry]);
		s.draw();
		expect(mocks.render).toHaveBeenCalledOnce();
		s.manager.dispose();
	});

	it('属性色の選択変更でバッファの色グループを更新する', () => {
		const s = setup(), entry = createTestVector();
		entry.style.colorProperty = 'color';
		s.manager.setEntries([entry]);
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		const previous = s.mesh().geometry, release = vi.spyOn(previous, 'dispose');
		expect((s.mesh().material as RawShaderMaterial).uniforms.rgba.value.x).toBe(1);
		entry.style.colorProperty = 'alternate';
		s.manager.setEntries([entry]);
		s.draw();
		expect(release).toHaveBeenCalledOnce();
		expect((s.mesh().material as RawShaderMaterial).uniforms.rgba.value.toArray()).toEqual([
			0,
			1,
			0,
			180 / 255
		]);
		s.manager.dispose();
	});

	it('面の設定と境界線の切替を、座標バッファを再作成せず反映する', () => {
		const s = setup();
		const entry = createGeoJson3DEntry('test-surface', {
			type: 'FeatureCollection',
			features: [{
				type: 'Feature',
				properties: {},
				geometry: {
					type: 'Polygon',
					coordinates: [[[1, 1, 10], [1.001, 1, 10], [1.001, 1, 30], [1, 1, 10]]]
				}
			}]
		}, 'Polygon');
		s.manager.setEntries([entry]);
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		expect(mocks.render).toHaveBeenCalledTimes(2);
		const outline = s.mesh().geometry, release = vi.spyOn(outline, 'dispose');
		entry.style.outline = { enabled: false };
		entry.style.heightOffset = -12;
		entry.style.showThroughTerrain = true;
		entry.style.wireframe = true;
		mocks.render.mockClear();
		s.manager.setEntries([entry]);
		s.draw();
		expect(mocks.render).toHaveBeenCalledOnce();
		expect(release).not.toHaveBeenCalled();
		const material = s.mesh().material as RawShaderMaterial;
		expect(material.wireframe).toBe(true);
		expect(material.depthTest).toBe(false);
		expect(material.uniforms.heightOffset.value).toBe(-12);
		entry.style.outline.enabled = true;
		s.manager.setEntries([entry]);
		s.draw();
		expect(s.mesh().geometry).toBe(outline);
		s.manager.dispose();
	});

	it('同じIDのデータ置換・削除・スタイル再読込でGPU資源を解放する', () => {
		const s = setup(), entry = createTestVector();
		s.manager.setEntries([entry]);
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		const oldGeometry = s.mesh().geometry, oldMaterial = s.mesh().material as RawShaderMaterial;
		const releaseGeometry = vi.spyOn(oldGeometry, 'dispose');
		const releaseMaterial = vi.spyOn(oldMaterial, 'dispose');
		entry.format.data = {
			type: 'FeatureCollection',
			features: [{
				type: 'Feature',
				properties: {},
				geometry: { type: 'Point', coordinates: [1, 1, 60] }
			}]
		};
		s.manager.setEntries([entry]);
		s.draw();
		expect(releaseGeometry).toHaveBeenCalledOnce();
		expect(s.mesh().geometry.getAttribute('position').getZ(0)).toBe(60);
		const releaseNext = vi.spyOn(s.mesh().geometry, 'dispose');
		s.layer.onRemove!(s.map, s.gl);
		expect(releaseNext).toHaveBeenCalledOnce();
		expect(releaseMaterial).toHaveBeenCalledOnce();
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		expect(s.mesh().geometry.getAttribute('position').getZ(0)).toBe(60);
		const releaseRestored = vi.spyOn(s.mesh().geometry, 'dispose');
		s.manager.setEntries([]);
		expect(releaseRestored).toHaveBeenCalledOnce();
		mocks.render.mockClear();
		s.draw();
		expect(mocks.render).not.toHaveBeenCalled();
		s.manager.dispose();
	});
});
