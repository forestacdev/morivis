import type { Vector3DEntry } from '$routes/map/data/types/model';
import type { ModelViewSession } from '$routes/map/utils/three/model-interaction-controller';
import { Box3, GridHelper, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { createVectorModelViewObject } from './model-view-object';

/** 単体ビューのcanvas・カメラ・資源を所有する。地図のrendererには触れない。 */
export const openVectorModelView = (initialEntry: Vector3DEntry, container: HTMLElement) => {
	let entry = {
		...initialEntry,
		style: { ...initialEntry.style },
		format: { ...initialEntry.format }
	} as Vector3DEntry;
	let object = createVectorModelViewObject(entry);
	let renderer: WebGLRenderer;
	try {
		renderer = new WebGLRenderer({ antialias: true, alpha: true });
	} catch (error) {
		object.dispose();
		throw error;
	}
	renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
	renderer.setClearColor(0x000000, 0);
	renderer.domElement.style.cssText =
		'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
	container.appendChild(renderer.domElement);
	const scene = new Scene();
	scene.add(object.group);
	const camera = new PerspectiveCamera(45, 1, 0.01, 1000000);
	const target = new Vector3();
	let grid: GridHelper | undefined;
	let frame = 0, disposed = false;
	const repaint = () => {
		if (disposed || frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			renderer.render(scene, camera);
		});
	};
	const resize = () => {
		const width = Math.max(1, container.clientWidth),
			height = Math.max(1, container.clientHeight);
		renderer.setSize(width, height, false);
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
		object.update(entry, width, height);
		repaint();
	};
	const bounds = () => new Box3().setFromObject(object.group);
	const fit = () => {
		const box = bounds(), size = box.getSize(new Vector3());
		const largest = Math.max(size.x, size.y, size.z, 1);
		box.getCenter(target);
		const distance = largest / (2 * Math.tan(Math.PI / 8)) * 0.75 / Math.min(1, camera.aspect);
		camera.position.copy(target).add(new Vector3(distance, distance * 0.7, distance));
		camera.near = Math.max(largest / 10000, 0.001);
		camera.far = Math.max(largest * 100, 1000);
		camera.lookAt(target);
		camera.updateProjectionMatrix();
		if (grid) {
			scene.remove(grid);
			grid.dispose();
		}
		grid = new GridHelper(Math.max(size.x, size.z, 1) * 2, 20, '#64748b', '#cbd5e1');
		grid.position.set(target.x, box.min.y - largest * 0.0001, target.z);
		scene.add(grid);
		repaint();
	};
	const size = bounds().getSize(new Vector3());
	const largest = Math.max(size.x, size.y, size.z, 1);
	const session: ModelViewSession = {
		camera,
		canvas: renderer.domElement,
		container,
		movementSpeed: Math.max(largest / 5, 1),
		getTarget: () => target.clone(),
		resetView: fit,
		resize
	};
	resize();
	fit();
	return {
		session,
		update: (next: Vector3DEntry) => {
			const a = entry.format, b = next.format;
			const same = a.type === b.type
				&& (a.type === 'geoarrow' && b.type === 'geoarrow'
					? a.table === b.table && a.geometryType === b.geometryType
					: a.type === 'geojson-3d' && b.type === 'geojson-3d' && a.data === b.data);
			if (!same || entry.style.colorProperty !== next.style.colorProperty) {
				const replacement = createVectorModelViewObject(next);
				scene.remove(object.group);
				object.dispose();
				object = replacement;
				scene.add(object.group);
			}
			entry = {
				...next,
				style: { ...next.style },
				format: { ...next.format }
			} as Vector3DEntry;
			object.update(
				entry,
				Math.max(1, container.clientWidth),
				Math.max(1, container.clientHeight)
			);
			repaint();
		},
		requestModelViewRepaint: repaint,
		closeModelView: () => {
			if (disposed) return;
			disposed = true;
			cancelAnimationFrame(frame);
			object.dispose();
			grid?.dispose();
			scene.clear();
			renderer.dispose();
			renderer.domElement.remove();
		}
	};
};
