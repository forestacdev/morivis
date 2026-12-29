import type { CustomRenderMethodInput, Map as MapLibreMap, Mat4f32 } from 'maplibre-gl';
import { Matrix4, type Mesh, type RawShaderMaterial, type Scene } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestPointCloud } from './__fixtures__/test-point-cloud';
import { PointCloudLayerManager } from './layer-manager';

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
	const manager = new PointCloudLayerManager();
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

describe('Three.js点群runtime', () => {
	it('投影切替・地形による行列更新を毎フレーム反映し、標高は変えない', () => {
		const s = setup();
		s.manager.setEntries([createTestPointCloud()]);
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		const geometry = s.mesh().geometry;
		const mercator = s.mesh().material as RawShaderMaterial;
		expect(mercator.uniforms.viewport.value.toArray()).toEqual([800, 600]);
		expect(mercator.uniforms.u_projection_matrix.value.elements).toEqual(
			Array.from(s.args.getProjectionData({ tileID: null }).mainMatrix)
		);
		expect(mercator.depthTest).toBe(true);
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
		expect(geometry.getAttribute('pointPosition').getZ(0)).toBe(20);
		expect(s.args.getProjectionData).toHaveBeenLastCalledWith({
			tileID: { canonical: expect.objectContaining({ z: 12 }), wrap: expect.closeTo(0) },
			applyGlobeMatrix: true
		});
		s.manager.dispose();
	});

	it('スタイル変更ではバッファを再作成せず、非表示・再表示・RGBAを維持する', () => {
		const s = setup(), entry = createTestPointCloud();
		s.manager.setEntries([entry]);
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		const geometry = s.mesh().geometry;
		entry.style.opacity = 0.3;
		entry.style.pointSize = 7;
		s.manager.setEntries([entry]);
		s.draw();
		expect(s.mesh().geometry).toBe(geometry);
		const material = s.mesh().material as RawShaderMaterial;
		expect(material.uniforms.opacity.value).toBe(0.3);
		expect(material.uniforms.pointSize.value).toBe(7);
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

	it('同じIDのデータ置換・削除・スタイル再読込でGPU資源を解放する', () => {
		const s = setup(), entry = createTestPointCloud();
		s.manager.setEntries([entry]);
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		const oldGeometry = s.mesh().geometry, oldMaterial = s.mesh().material as RawShaderMaterial;
		const releaseGeometry = vi.spyOn(oldGeometry, 'dispose');
		const releaseMaterial = vi.spyOn(oldMaterial, 'dispose');
		entry.format.positions = new Float32Array([0, 0, 50, 0.01, 0.02, 60]);
		s.manager.setEntries([entry]);
		s.draw();
		expect(releaseGeometry).toHaveBeenCalledOnce();
		expect(s.mesh().geometry.getAttribute('pointPosition').getZ(0)).toBe(60);
		const releaseNext = vi.spyOn(s.mesh().geometry, 'dispose');
		s.layer.onRemove!(s.map, s.gl);
		expect(releaseNext).toHaveBeenCalledOnce();
		expect(releaseMaterial).toHaveBeenCalledOnce();
		s.layer.onAdd!(s.map, s.gl);
		s.draw();
		expect(s.mesh().geometry.getAttribute('pointPosition').getZ(0)).toBe(60);
		const releaseRestored = vi.spyOn(s.mesh().geometry, 'dispose');
		s.manager.setEntries([]);
		expect(releaseRestored).toHaveBeenCalledOnce();
		mocks.render.mockClear();
		s.draw();
		expect(mocks.render).not.toHaveBeenCalled();
		s.manager.dispose();
	});
});
