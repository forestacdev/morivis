import type { AdjustableRange, BaseMetaData, Opacity } from '$routes/map/data/types';
import type { MediaData } from '$routes/map/data/types/details';
import type {
	ColorMapType,
	RasterDimensionState,
	RasterDiscreteDimension
} from '$routes/map/data/types/raster';
import type { VectorEntryGeometryType } from '$routes/map/data/types/vector';
import type { AttributeView } from '$routes/map/data/types/vector/properties';
import type { ColorsStyle } from '$routes/map/data/types/vector/style';
import type { FeatureCollection } from '$routes/map/types/geojson';
import type { ModelAttributes } from '$routes/map/utils/three/model-attributes';
import type { Table } from 'apache-arrow';
import type { Geometry } from 'geojson';

interface ModelMetaData extends BaseMetaData {
	altitude?: number;
}

export interface ModelAnimationClip {
	name: string;
	/** モデルファイル内に含まれる Three.js のアニメーション。 */
	type?: 'embedded';
}

/** PMX/PMD に適用する MikuMikuDance モーション。 */
export interface VmdModelAnimationClip {
	name: string;
	type: 'vmd';
	url: string;
}

/** PMX に適用する MikuMikuDance の静止ポーズ。 */
export interface VpdModelAnimationClip {
	name: string;
	type: 'vpd';
	url: string;
	/** 足などのIKを適用する。未指定時はtrue。 */
	ik?: boolean;
}

/** VRM に適用する VRM Animation モーション。 */
export interface VrmaModelAnimationClip {
	name: string;
	type: 'vrma';
	url: string;
}

export interface ModelAnimationProperties {
	clips: Array<
		ModelAnimationClip | VmdModelAnimationClip | VpdModelAnimationClip | VrmaModelAnimationClip
	>;
	/** 初期選択するプリセット。未指定時は先頭。PMX は -1 で「なし」。 */
	defaultClipIndex?: number;
	/** 初回表示時に既定プリセットを再生する。 */
	autoPlay?: boolean;
	/** 初回表示時の再生速度。 */
	defaultSpeed?: number;
	/** 初回表示時に繰り返し再生する。未指定時は有効。 */
	defaultLoop?: boolean;
}

/** モーフ番号ごとの手動指定値（0〜1）。未指定はモーションに従う。 */
export type PmxMorphWeights = Record<string, number>;

export interface ModelAnimationState {
	/** PMX は -1 でモーション・ポーズを適用しない。 */
	currentClipIndex: number;
	playing: boolean;
	speed: number;
	loop: boolean;
}

/** IFC の実体クラスと属性キーを限定して、初期表示用の色分け候補を定義する。 */
export interface IfcPartColorProfile {
	type: 'part-colors';
	elementTypes: string[];
	attributeKeys: string[];
}

export type IfcExtractionProfile = IfcPartColorProfile;

/** GLB の _prop_id で参照する、モデルentry内の部材詳細。 */
export interface ModelPartData {
	name: string;
	description?: string;
	url?: string;
	medias?: MediaData[];
	attributes?: ModelAttributes;
}

export interface ModelEntryProperties {
	/** メッシュ内のノードのローカル変換。dimensionの各時刻に対応し、nullは非表示。 */
	nodeTransforms?: {
		nodeName: string;
		/** 列優先4×4行列。描画オブジェクトは保持しない。 */
		frames: (number[] | null)[];
	}[];
	/** 単体ビューで床グリッドを置く、モデルローカル座標の Y 値。 */
	modelView?: {
		floorY?: number;
	};
	/** 部材属性を外部辞書へ関連付けるための表示設定。 */
	attributeView?: Pick<AttributeView, 'relations'>;
	temporal?: {
		dimension: RasterDiscreteDimension;
	};
	animation?: ModelAnimationProperties;
	ifc?: {
		extractionProfiles: IfcExtractionProfile[];
	};
	/** GLB のノードに付与した _prop_id ごとの詳細情報。 */
	detailsById?: Record<string, ModelPartData>;
}

interface BaseModelEntry {
	id: string;
	type: 'model';
	metaData: ModelMetaData;
	properties?: ModelEntryProperties;
	interaction: {
		clickable: boolean;
	};
	state?: {
		dimension?: RasterDimensionState;
		animation?: ModelAnimationState;
		pmxMorphWeights?: PmxMorphWeights;
	};
}

export interface MeshShadingStyle {
	enabled: boolean;
	shadeStrength: number;
	ambientStrength: number;
	azimuthDeg: number;
	elevationDeg: number;
}

export const DEFAULT_MESH_SHADING: MeshShadingStyle = {
	enabled: false,
	shadeStrength: 0.85,
	ambientStrength: 0.8,
	azimuthDeg: 135,
	elevationDeg: 55
};

/** UV 座標の境界を描くエッジ表示の設定。 */
export interface MeshEdgeStyle {
	enabled: boolean;
	color: string;
	thickness: number;
}

export const DEFAULT_MESH_EDGE: MeshEdgeStyle = {
	enabled: false,
	color: '#cecece',
	thickness: 0.001
};

export interface MeshHeightColorRampStyle {
	enabled: boolean;
	colorMap: ColorMapType;
	range?: AdjustableRange;
	min?: number;
	max?: number;
	sourceMin?: number;
	sourceMax?: number;
	sourceSign?: 1 | -1;
}

export interface MeshTransformOptionStyle {
	/** 再ジオリファレンスの可否。未指定時はtrue。 */
	georeference?: boolean;
	scale?: boolean;
	rotation?: boolean;
	/** 地形メッシュなど、高さ倍率の編集が必要な場合のみ有効にする。既定はfalse。 */
	heightScale?: boolean;
	/** 高さオフセットの編集可否。既定はtrue。 */
	heightOffset?: boolean;
}

export interface ProjectedModelGeoreference {
	type: 'projected';
	epsg: string;
	projectedOrigin: [number, number, number];
	unitScaleMeters?: number;
	coordinateSpace?: 'object' | 'root-children' | 'ifc-z-up';
}

export interface ModelTransformStyle {
	transformOptions?: MeshTransformOptionStyle;
	transform: {
		lng: number;
		lat: number;
		altitude: number;
		/** 高さオフセット（常に適用、地形時はaltitude+heightOffset） */
		heightOffset?: number;
		/** Y 方向だけに効く高さ倍率 */
		heightScale?: number;
		/** UI には出さない読み込み基準のスケール */
		baseScale?: number;
		/** UI には出さない読み込み基準の回転 */
		baseRotationX?: number;
		baseRotationY?: number;
		baseRotationZ?: number;
		/** 利用者が操作する倍率の10進指数。未指定は0として扱う。 */
		scaleUnit?: number;
		scale: number;
		rotationX: number;
		rotationY: number;
		rotationZ: number;
	};
}

/** 描画時のローカル座標におけるモデル範囲 [minX, minY, minZ, maxX, maxY, maxZ]。 */
export type ModelLocalBounds = [number, number, number, number, number, number];

export interface MeshStyle extends ModelTransformStyle {
	type: 'mesh';
	/** Minecraftのリージョン境界と名前。通常表示では明示的に有効にした場合のみ表示する。 */
	minecraftGrid?: { visible: boolean; labels: boolean; };
	opacity: Opacity;
	visible?: boolean;
	wireframe: boolean;
	/** 描画する面。未指定時は元の材質設定を維持する。 */
	faceSide?: 'source' | 'double' | 'front';
	/** FBXに含まれるNURBS曲線を表示する。未指定時は表示する。 */
	showFbxCurves?: boolean;
	/** FBXに残された文字属性を3Dテキストとして表示する。未指定時は表示する。 */
	showFbxText?: boolean;
	/** true のとき地形の地下にある部分も前面に表示する。 */
	showThroughTerrain: boolean;
	color: string;
	/** IFC など、モデル内パーツの属性を使う色分け設定。 */
	partColors?: ColorsStyle;
	shading?: MeshShadingStyle;
	edge?: MeshEdgeStyle;
	heightColorRamp?: MeshHeightColorRampStyle;
}

/** PLY / SPZ の 3D Gaussian Splatting 向けスタイル。 */
export interface GaussianSplatStyle extends ModelTransformStyle {
	type: 'gaussian-splat';
	opacity: Opacity;
	visible?: boolean;
	/** 元データのスプラット半径に掛ける表示倍率。 */
	splatScale: number;
}

export interface Tiles3DMeshStyle {
	type: '3d-tiles-mesh';
	opacity: Opacity;
	visible?: boolean;
	/** 元の高さに加えるメートル値。負の値で下げる。 */
	heightOffset?: number;
	color: string;
	/** 元のPBRマテリアルと、照明の影響を受けない表示を切り替える。 */
	lighting: 'pbr' | 'flat';
}

export interface PointCloudStyle {
	type: 'point-cloud';
	opacity: Opacity;
	visible?: boolean;
	pointSize: number;
}

export interface GeoArrowStyle {
	type: 'geoarrow';
	opacity: Opacity;
	visible?: boolean;
	color: string;
	/** GeoJSON 3Dで色コードを読む属性名。未指定なら単色。 */
	colorProperty?: string;
	/** 面の陰影。点と線には適用しない。 */
	shading?: MeshShadingStyle;
	wireframe?: boolean;
	/** 未指定時は表面のみを描画する。 */
	faceSide?: 'double' | 'front';
	showThroughTerrain?: boolean;
	/** 元の標高へ加えるメートル値。 */
	heightOffset?: number;
	/** ポリゴンの境界線。太さはCSSピクセル。未指定なら従来の境界線を表示。 */
	outline?: { enabled: boolean; color?: string; width?: number; };
}

/** mesh 系 model entry の入力形式。主に three.js 側で読む 3D モデル形式を表す。 */
export type MeshFormatType =
	| 'gltf'
	| 'vrm'
	| 'obj'
	| '3ds'
	| 'dae'
	| '3dm'
	| 'fbx'
	| 'vrml'
	| 'drc'
	| '3mf'
	| 'amf'
	| 'stl'
	| 'ifc'
	| 'pmx'
	| 'usd';

/** 上方向のメタデータを持たないmesh形式に対して、利用者が指定する入力座標軸。 */
export type MeshUpAxis = 'y' | 'z';

/** 入力モデルの1座標単位が表す量。メートルへの換算はtransformで保持する。 */
export type ModelSourceUnit = 'minecraft-block';

/** 指定ズーム以下で選択する、同一モデルの下位表示解像度。 */
export interface ModelLodLevel {
	maxZoom: number;
	url: string;
}

export interface MeshEntry<T> extends BaseModelEntry {
	format: {
		type: MeshFormatType;
		url: string;
		/** glTF / GLB の下位表示解像度。url は最高解像度を表す。 */
		lods?: ModelLodLevel[];
		/** 再変換せずに直接ダウンロードするための元ファイル名 */
		sourceFileName?: string;
		mtlUrl?: string;
		resourceUrls?: Record<string, string>;
		normalizeToLocalOrigin?: boolean;
		upAxis?: MeshUpAxis;
		sourceUnit?: ModelSourceUnit;
		/** Minecraftワールド原点をローカル座標原点として保持したリージョン。 */
		minecraftRegion?: { x: number; z: number; };
		/** 一括読み込みした全リージョン。minecraftRegionは先頭を保持する。 */
		minecraftRegions?: { x: number; z: number; }[];
		georeference?: ProjectedModelGeoreference;
		localBounds?: ModelLocalBounds;
	};
	style: T;
}

export interface Tiles3DEntry<T> extends BaseModelEntry {
	format: {
		type: '3d-tiles';
		url: string;
	};
	style: T;
}

export interface PointCloudEntry extends BaseModelEntry {
	format: {
		type: 'point-cloud';
		/** Blob URL of the LAS/LAZ file (未変換時) */
		url?: string;
		/** 変換済みの位置データ [x,y,z, x,y,z, ...] */
		positions?: Float32Array;
		/** 位置データをメートル差分で保持する場合の地理座標原点 [経度, 緯度, 高さ] */
		coordinateOrigin?: [number, number, number];
		/** 色データ [r,g,b, r,g,b, ...] (0-255) */
		colors?: Uint8Array;
		/** 点数 */
		pointCount: number;
	};
	style: PointCloudStyle;
}

/** Three.js で描画するPLY / SPZ の 3D Gaussian Splatting entry。 */
export interface GaussianSplatEntry extends BaseModelEntry {
	format: {
		type: 'gaussian-splat';
		url: string;
		sourceFileName?: string;
		encoding: 'ply' | 'spz';
		localBounds?: ModelLocalBounds;
	};
	properties?: ModelEntryProperties & {
		gaussianSplat: {
			splatCount: number;
			shDegree: number;
		};
	};
	style: GaussianSplatStyle;
}

export interface GeoArrowEntry extends BaseModelEntry {
	format: {
		type: 'geoarrow';
		table: Table;
		geometryType: VectorEntryGeometryType;
	};
	style: GeoArrowStyle;
}

export interface GeoJson3DEntry extends BaseModelEntry {
	format: {
		type: 'geojson-3d';
		data: FeatureCollection<Geometry>;
		geometryType: VectorEntryGeometryType;
	};
	style: GeoArrowStyle;
}

/** Three.js 側で扱うベクター系 3D entry。 */
export type Vector3DEntry = GeoArrowEntry | GeoJson3DEntry;

export type AnyMeshEntry = MeshEntry<MeshStyle>;
export type ThreeModelEntry = AnyMeshEntry | GaussianSplatEntry;
export type ModelViewEntry = ThreeModelEntry | Vector3DEntry;
export type ThreeModelStyle = MeshStyle | GaussianSplatStyle;

export type AnyTiles3DEntry = Tiles3DEntry<Tiles3DMeshStyle> | Tiles3DEntry<PointCloudStyle>;

export type MeshStyleEntry = MeshEntry<MeshStyle>;
export type Tiles3DMeshStyleEntry = Tiles3DEntry<Tiles3DMeshStyle>;
export type PointCloudStyleEntry = Tiles3DEntry<PointCloudStyle> | PointCloudEntry;

/**
 * morivis の model 系内部モデル。
 * 形状と入力形式に応じたThree.js描画runtimeの分岐元になる。
 */
export type MorivisModelEntry =
	| ThreeModelEntry
	| AnyTiles3DEntry
	| PointCloudEntry
	| Vector3DEntry;
