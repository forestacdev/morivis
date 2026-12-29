import { Box3, type Scene, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestVector } from './__fixtures__/test-vector';
import { openVectorModelView } from './model-view';
const mocks = vi.hoisted(() => ({
	render: vi.fn(),
	dispose: vi.fn(),
	remove: vi.fn(),
	size: vi.fn(),
	pixelRatio: vi.fn()
}));
vi.mock('three', async importOriginal => ({
	...await importOriginal<typeof import('three')>(),
	WebGLRenderer: class {
		domElement = { style: {}, remove: mocks.remove };
		setPixelRatio = mocks.pixelRatio;
		setSize = mocks.size;
		setClearColor = vi.fn();
		render = mocks.render;
		dispose = mocks.dispose;
	}
}));
let scheduled: FrameRequestCallback[] = [];
beforeEach(() => {
	vi.clearAllMocks();
	scheduled = [];
	vi.stubGlobal('window', { devicePixelRatio: 2 });
	vi.stubGlobal(
		'requestAnimationFrame',
		vi.fn((cb: FrameRequestCallback) => {
			scheduled.push(cb);
			return scheduled.length;
		})
	);
	vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

describe('3Dベクターのモデルビューsession', () => {
	it('地図なしで開き、カメラとサイズを設定して終了時にcanvasを外す', () => {
		const container = {
			clientWidth: 800,
			clientHeight: 600,
			appendChild: vi.fn()
		} as unknown as HTMLElement;
		const view = openVectorModelView(createTestVector(), container);
		expect(container.appendChild).toHaveBeenCalledOnce();
		expect(view.session.camera.position.length()).toBeGreaterThan(0);
		expect(mocks.size).toHaveBeenCalledWith(800, 600, false);
		view.requestModelViewRepaint();
		expect(requestAnimationFrame).toHaveBeenCalledOnce();
		scheduled[0](0);
		expect(mocks.render).toHaveBeenCalledOnce();
		view.closeModelView();
		view.closeModelView();
		expect(mocks.dispose).toHaveBeenCalledOnce();
		expect(mocks.remove).toHaveBeenCalledOnce();
		expect(cancelAnimationFrame).toHaveBeenCalled();
	});
	it('スタイルを更新しても視点を戻さず、リセットで現在のモデルに合わせる', () => {
		const container = {
			clientWidth: 800,
			clientHeight: 600,
			appendChild: vi.fn()
		} as unknown as HTMLElement;
		const entry = createTestVector(), view = openVectorModelView(entry, container);
		scheduled[0](0);
		view.session.camera.position.set(100, 200, 300);
		entry.style.heightOffset = 20;
		view.update(entry);
		scheduled[1](0);
		expect(view.session.camera.position.toArray()).toEqual([100, 200, 300]);
		view.session.resetView();
		expect(view.session.getTarget().y).toBe(20);
		view.closeModelView();
	});
});
