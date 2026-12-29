import type { Vector3DEntry } from '$routes/map/data/types/model';
import type { CustomLayerInterface, Map as MapLibreMap } from '$routes/map/utils/maplibre';
import { BufferGeometry, Camera, Mesh, RawShaderMaterial, Scene, WebGLRenderer } from 'three';
import { VECTOR_3D_LAYER_ID } from './constants';
import { createVectorParts, type VectorPart } from './geometry';
import { createVectorMaterial, updateVectorMaterial } from './material';

type Runtime = { entry: Vector3DEntry; parts: VectorPart[]; };

/** ベクターのGPU資源だけを管理する。入力・保存形式はVector3DEntryのまま。 */
export class Vector3DLayerManager {
	private entries: Vector3DEntry[] = [];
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

	setEntries = (entries: Vector3DEntry[]) => {
		this.entries = entries.map(
			entry => ({
				...entry,
				style: { ...entry.style },
				format: { ...entry.format }
			} as Vector3DEntry)
		);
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
			const unchanged = a?.type === b.type
				&& (a.type === 'geoarrow' && b.type === 'geoarrow'
					? a.table === b.table && a.geometryType === b.geometryType
					: a.type === 'geojson-3d' && b.type === 'geojson-3d' && a.data === b.data);
			if (
				previous && unchanged
				&& previous.entry.style.colorProperty === entry.style.colorProperty
			) previous.entry = entry;
			else {
				const parts = createVectorParts(entry);
				if (previous) this.releaseRuntime(previous);
				this.runtimes.set(entry.id, { entry, parts });
			}
		}
		this.map?.triggerRepaint();
	};

	createLayer = (): CustomLayerInterface => ({
		id: VECTOR_3D_LAYER_ID,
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
			const canvas = this.map.getCanvas();
			this.renderer.resetState();
			try {
				for (const entry of this.entries) {
					const parts = this.runtimes.get(entry.id)?.parts;
					if (!parts) continue;
					if (entry.style.visible === false || entry.style.opacity <= 0) continue;
					for (const chunk of parts) {
						if (chunk.kind === 'outline' && entry.style.outline?.enabled === false) {
							continue;
						}
						const materialKey = `${args.shaderData.variantName}:${chunk.kind}`;
						let material = this.materials.get(materialKey);
						if (!material) {
							material = createVectorMaterial(args.shaderData, chunk.kind);
							this.materials.set(materialKey, material);
						}
						const tileLng = (chunk.tile.x + 0.5) / 2 ** chunk.tile.z * 360 - 180;
						const wrap = Math.round((this.map.getCenter().lng - tileLng) / 360);
						const projection = args.getProjectionData({
							tileID: { canonical: chunk.tile, wrap },
							applyGlobeMatrix: true
						});
						updateVectorMaterial(
							material,
							projection,
							entry,
							chunk,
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
		for (const chunk of runtime.parts) {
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
