import { createTestVector } from '$routes/map/utils/vector3d/__fixtures__/test-vector';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import ModelOptionMenu from './ModelOptionMenu.svelte';

vi.mock('./model_option/MeshOption.svelte', () => ({ default: () => {} }));
vi.mock('./model_option/GaussianSplatOption.svelte', () => ({ default: () => {} }));
vi.mock('./model_option/PoinbtCloudOption..svelte', () => ({ default: () => {} }));
vi.mock('./model_option/Tiles3DMeshOption.svelte', () => ({ default: () => {} }));
vi.mock(
	'$routes/map/utils/three/layer-manager',
	() => ({ threeJsManager: { loadHighestDetailLod: vi.fn() } })
);
vi.mock('$routes/stores/map', () => ({ mapStore: { setVector3DStyle: vi.fn() } }));
vi.mock('$routes/stores', async () => {
	const { writable } = await import('svelte/store');
	return { modelViewRequest: writable(null), openModelView: vi.fn(), closeModelView: vi.fn() };
});
vi.mock('$routes/stores/layers', async () => {
	const { writable } = await import('svelte/store');
	return { activeLayerIdsStore: writable([]) };
});
vi.mock('$routes/stores/ui', async () => {
	const { writable } = await import('svelte/store');
	return { modelGeoreferenceRequest: writable(null) };
});

describe('3Dベクターのモデルビュー導線', () => {
	it('3D GeoJSON / CityGML共通のentryに開くボタンを表示する', () => {
		const entry = createTestVector();
		entry.format.geometryType = 'Polygon';
		const { body } = render(ModelOptionMenu, {
			props: { layerEntry: entry, showColorOption: false, showDimensionOption: false }
		});
		expect(body).toContain('モデルビューで開く');
		expect(body).not.toContain('位置合わせをする');
	});
});
