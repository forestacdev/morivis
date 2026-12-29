import type { PointCloudEntry } from '$routes/map/data/types/model';
import type { CustomLayerInterface, Map as MapLibreMap } from '$routes/map/utils/maplibre';
import { BufferGeometry, Camera, Mesh, RawShaderMaterial, Scene, WebGLRenderer } from 'three';
import { POINT_CLOUD_LAYER_ID } from './constants';
import { createPointCloudChunks, type PointCloudChunk } from './geometry';
import { createPointCloudMaterial, updatePointCloudMaterial } from './material';

type Runtime = { entry: PointCloudEntry; chunks: PointCloudChunk[]; };

/** 点群のGPU資源だけを管理する。入力・保存形式はPointCloudEntryのまま。 */
export class PointCloudLayerManager {
	private entries: PointCloudEntry[] = [];
	private runtimes = new Map<string, Runtime>();
	private materials = new Map<string, RawShaderMaterial>();
	private renderer: WebGLRenderer | null = null;
	private map: MapLibreMap | null = null;
	private scene = new Scene();
	private camera = new Camera();
	// 各チャンクを同じMeshで描き、投影uniformを描画直前に切り替える。
	private emptyGeometry = new BufferGeometry();
	private emptyMaterial = new RawShaderMaterial();
	private mesh = new Mesh(this.emptyGeometry, this.emptyMaterial);

	constructor() {
		this.mesh.frustumCulled = false;
		this.scene.add(this.mesh);
	}

	setEntries = (entries: PointCloudEntry[]) => {
		this.entries = entries.map(entry => ({
			...entry,
			style: { ...entry.style },
			format: {
				...entry.format,
				coordinateOrigin: entry.format.coordinateOrigin
					? [...entry.format.coordinateOrigin]
					: undefined
			}
		}));
		if (!this.renderer) return;
		const ids = new Set(entries.map(entry => entry.id));
		for (const [id, runtime] of this.runtimes) {
			if (!ids.has(id)) {
				this.releaseRuntime(runtime);
				this.runtimes.delete(id);
			}
		}
		for (const entry of this.entries) {
			const previous = this.runtimes.get(entry.id);
			const a = previous?.entry.format, b = entry.format;
			const unchanged = a && a.positions === b.positions && a.colors === b.colors
				&& a.pointCount === b.pointCount
				&& a.coordinateOrigin?.join(',') === b.coordinateOrigin?.join(',');
			if (previous && unchanged) previous.entry = entry;
			else {
				const chunks = createPointCloudChunks(entry.format);
				if (previous) this.releaseRuntime(previous);
				this.runtimes.set(entry.id, { entry, chunks });
			}
		}
		this.map?.triggerRepaint();
	};

	createLayer = (): CustomLayerInterface => ({
		id: POINT_CLOUD_LAYER_ID,
		type: 'custom',
		renderingMode: '3d',
		onAdd: (map, gl) => {
			this.map = map;
			this.renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl });
			this.renderer.autoClear = false;
			this.setEntries(this.entries);
		},
		render: (_gl, args) => {
			if (!this.map || !this.renderer) return;
			let material = this.materials.get(args.shaderData.variantName);
			if (!material) {
				material = createPointCloudMaterial(args.shaderData);
				this.materials.set(args.shaderData.variantName, material);
			}
			const canvas = this.map.getCanvas();
			this.renderer.resetState();
			try {
				for (const entry of this.entries) {
					const chunks = this.runtimes.get(entry.id)?.chunks;
					if (!chunks) continue;
					if (entry.style.visible === false || entry.style.opacity <= 0) continue;
					for (const chunk of chunks) {
						const tileLng = (chunk.tile.x + 0.5) / 2 ** chunk.tile.z * 360 - 180;
						const wrap = Math.round((this.map.getCenter().lng - tileLng) / 360);
						const projection = args.getProjectionData({
							tileID: { canonical: chunk.tile, wrap },
							applyGlobeMatrix: true
						});
						updatePointCloudMaterial(
							material,
							projection,
							entry.style,
							canvas.clientWidth,
							canvas.clientHeight
						);
						this.mesh.geometry = chunk.geometry;
						this.mesh.material = material;
						material.uniformsNeedUpdate = true;
						this.renderer.render(this.scene, this.camera);
					}
				}
			} finally {
				this.renderer.resetState();
			}
		},
		onRemove: () => this.releaseRenderer()
	});

	private releaseRuntime = (runtime: Runtime) => {
		for (const chunk of runtime.chunks) {
			if (this.mesh.geometry === chunk.geometry) this.mesh.geometry = this.emptyGeometry;
			chunk.geometry.dispose();
		}
	};
	private releaseRenderer = () => {
		for (const runtime of this.runtimes.values()) this.releaseRuntime(runtime);
		this.runtimes.clear();
		for (const material of this.materials.values()) material.dispose();
		this.materials.clear();
		this.mesh.material = this.emptyMaterial;
		this.renderer?.dispose();
		this.renderer = null;
		this.map = null;
	};
	dispose = () => {
		this.releaseRenderer();
		this.entries = [];
	};
}
