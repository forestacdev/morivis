/**
 * COG (Cloud Optimized GeoTIFF) タイルマネージャ
 *
 * リモートCOGへの接続を管理し、Webメルカトルタイル座標 (z, x, y) に対応する
 * ラスターデータを geotiff.js の HTTP Range request で効率的に読み取る。
 */
import { resolveCogProxyUrl } from '$routes/map/utils/platform/request';
import type { GeoTIFF, GeoTIFFImage, TypedArray } from 'geotiff';

import { fromUrl } from '$routes/map/utils/formats/geotiff/reader';
import proj4 from 'proj4';
import { buildTriangulation, type Triangle } from './triangulation';

export interface CogMetadata {
	/** フル解像度の幅 */
	fullWidth: number;
	/** フル解像度の高さ */
	fullHeight: number;
	/** バンド数 */
	numBands: number;
	/** nodata値 */
	nodata: number | null;
	/** WGS84 bbox [minLon, minLat, maxLon, maxLat] */
	bbox: [number, number, number, number];
	/** オーバービュー情報（index → {width, height}） */
	overviews: { index: number; width: number; height: number; }[];
	/** 推奨 minZoom */
	minZoom: number;
	/** 推奨 maxZoom */
	maxZoom: number;
	/** バンドごとのサンプルmin/max（サムネイル用小サンプルから） */
	sampleRanges: { min: number; max: number; }[];
	/** COG内部タイルサイズ（256 or 512） */
	tileSize: 256 | 512;
}

interface CogImage {
	image: GeoTIFFImage;
	mask?: GeoTIFFImage;
}

interface CogConnection {
	tiff: GeoTIFF;
	/** 元のIFD番号をキーにして保持する。マスクを除外しても番号を詰めない。 */
	images: Map<number, CogImage>;
	metadata: CogMetadata;
	/** COGネイティブ座標系のbbox（ピクセルウィンドウ計算用） */
	nativeBbox: [number, number, number, number];
	/** COGのproj4定義名（EPSG:XXXX）。EPSG:4326の場合はnull */
	projName: string | null;
}

const connections = new Map<string, CogConnection>();

// --- タイルデータ LRU キャッシュ ---

type TileResult = {
	bands: TypedArray[];
	srcWidth: number;
	srcHeight: number;
	triangles: Triangle[] | null;
};

const TILE_CACHE_MAX = 256;
const tileCache = new Map<string, TileResult>();

const tileCacheGet = (key: string): TileResult | undefined => {
	const value = tileCache.get(key);
	if (value !== undefined) {
		// LRU: 再挿入で最新に
		tileCache.delete(key);
		tileCache.set(key, value);
	}
	return value;
};

const tileCacheSet = (key: string, value: TileResult): void => {
	if (tileCache.size >= TILE_CACHE_MAX) {
		// 最古のエントリを削除
		const oldest = tileCache.keys().next().value;
		if (oldest !== undefined) tileCache.delete(oldest);
	}
	tileCache.set(key, value);
};

// --- タイル座標 ↔ 経緯度変換 ---

const tileToLon = (x: number, z: number): number => (x / Math.pow(2, z)) * 360 - 180;

const tileToLat = (y: number, z: number): number => {
	const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
	return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};

/** ズームレベルでのピクセルあたりの度数（赤道上） */
const degreesPerPixel = (z: number, tileSize: number): number => 360 / (Math.pow(2, z) * tileSize);

/** COGのピクセルあたりの度数 */
const cogDegreesPerPixel = (bbox: [number, number, number, number], width: number): number =>
	(bbox[2] - bbox[0]) / width;

/** ズームレベルに最適なオーバービューを選択 */
const selectOverviewForZoom = (conn: CogConnection, z: number, tileSize: number): CogImage => {
	const targetDpp = degreesPerPixel(z, tileSize);
	return selectOverviewForResolution(conn, targetDpp);
};

const selectOverviewForResolution = (conn: CogConnection, targetDpp: number): CogImage => {
	const { overviews, bbox, fullWidth } = conn.metadata;

	// フル解像度のdpp
	const fullDpp = cogDegreesPerPixel(bbox, fullWidth);

	// ターゲットdpp以下（＝十分な解像度）のオーバービューの中で、
	// 最もdppが大きい（＝最も低解像度だが十分な）ものを選ぶ。
	// どのオーバービューも解像度不足ならフル解像度を使う。
	let bestIndex = 0; // デフォルトはフル解像度
	let bestDpp = fullDpp;

	for (const ovr of overviews) {
		const ovrDpp = cogDegreesPerPixel(bbox, ovr.width);
		if (ovrDpp <= targetDpp && ovrDpp > bestDpp) {
			bestIndex = ovr.index;
			bestDpp = ovrDpp;
		}
	}

	return conn.images.get(bestIndex)!;
};

/** データと同じ窓・最近傍補間で内部マスクを読み、無効画素を全バンドでNaNにする。 */
const readMaskedBands = async (
	{ image, mask }: CogImage,
	options: { window: number[]; width: number; height: number; }
): Promise<TileResult['bands']> => {
	const [rasters, maskRasters] = await Promise.all([
		image.readRasters(options),
		mask?.readRasters({ ...options, samples: [0] })
	]);
	const bands = Array.from(rasters as TypedArray[]);
	if (!maskRasters) return bands;
	const validity = maskRasters[0] as ArrayLike<number>;
	// NaNは既存の単バンド・RGB描画で透過になり、min/max集計からも除外される。
	return bands.map(band => {
		// 32bit整数・64bit浮動小数点は、マスク反映時に値やNoDataを丸めない。
		const copy = band.BYTES_PER_ELEMENT <= 2 || band instanceof Float32Array
			? Float32Array.from(band)
			: Float64Array.from(band);
		for (let i = 0; i < copy.length; i++) {
			if (validity[i] === 0) copy[i] = NaN;
		}
		return copy;
	});
};

// --- getMinMax ユーティリティ ---

const getMinMax = (
	data: ArrayLike<number>,
	nodata: number | null
): { min: number; max: number; } => {
	let min = Infinity;
	let max = -Infinity;
	for (let i = 0; i < data.length; i++) {
		const v = data[i];
		if (nodata !== null && v === nodata) continue;
		if (!isFinite(v)) continue;
		if (v < min) min = v;
		if (v > max) max = v;
	}
	if (!isFinite(min)) {
		min = 0;
		max = 1;
	}
	return { min, max };
};

// --- CRS検出 & bbox変換 ---

/** GeoKeysからEPSGコードを取得 */
const getEpsgFromGeoKeys = (image: GeoTIFFImage): number | null => {
	const geoKeys = image.getGeoKeys();
	if (!geoKeys) return null;
	// ProjectedCSTypeGeoKey (投影座標系) が優先
	if (geoKeys.ProjectedCSTypeGeoKey && geoKeys.ProjectedCSTypeGeoKey !== 32767) {
		return geoKeys.ProjectedCSTypeGeoKey;
	}
	// GeographicTypeGeoKey (地理座標系)
	if (geoKeys.GeographicTypeGeoKey && geoKeys.GeographicTypeGeoKey !== 32767) {
		return geoKeys.GeographicTypeGeoKey;
	}
	return null;
};

/** epsg.ioからproj4定義を取得してproj4に登録 */
const registerEpsg = async (epsgCode: number): Promise<string | null> => {
	const defName = `EPSG:${epsgCode}`;
	// 既に登録済みか確認
	try {
		proj4(defName);
		return defName;
	} catch {
		// 未登録
	}
	try {
		const res = await fetch(`https://epsg.io/${epsgCode}.proj4`);
		if (!res.ok) return null;
		const proj4String = (await res.text()).trim();
		if (!proj4String || !proj4String.startsWith('+')) return null;
		proj4.defs(defName, proj4String);
		return defName;
	} catch {
		return null;
	}
};

/** bboxをWGS84に変換 */
const transformBboxToWgs84 = (
	rawBbox: number[],
	projName: string
): [number, number, number, number] => {
	const [llX, llY] = proj4(projName, 'EPSG:4326', [rawBbox[0], rawBbox[1]]);
	const [urX, urY] = proj4(projName, 'EPSG:4326', [rawBbox[2], rawBbox[3]]);
	return [llX, llY, urX, urY];
};

// --- 公開API ---

export const CogTileManager = {
	/**
	 * COGを開いてメタデータを読み取り、接続を登録する
	 * サムネイル生成用のサンプルバンドデータも返す
	 */
	register: async (
		entryId: string,
		url: string
	): Promise<{
		metadata: CogMetadata;
		sampleBands: ArrayLike<number>[];
		sampleWidth: number;
		sampleHeight: number;
	}> => {
		// 既に登録済みならメタデータを返す（サンプルデータは再取得不可）
		const existing = connections.get(entryId);
		if (existing) {
			return {
				metadata: existing.metadata,
				sampleBands: [],
				sampleWidth: 0,
				sampleHeight: 0
			};
		}

		const tiff = await fromUrl(resolveCogProxyUrl(url));
		const fullImage = await tiff.getImage();
		const fullWidth = fullImage.getWidth();
		const fullHeight = fullImage.getHeight();
		const numBands = fullImage.getSamplesPerPixel();

		// nodata
		const gdalNodata = fullImage.getGDALNoData();
		const nodata = gdalNodata !== null ? gdalNodata : null;

		// bbox（CRS検出 → WGS84に変換）
		const rawBbox = fullImage.getBoundingBox();
		let bbox: [number, number, number, number] = [
			rawBbox[0],
			rawBbox[1],
			rawBbox[2],
			rawBbox[3]
		];

		const nativeBbox: [number, number, number, number] = [...bbox];
		let resolvedProjName: string | null = null;

		const epsgCode = getEpsgFromGeoKeys(fullImage);
		if (epsgCode && epsgCode !== 4326) {
			resolvedProjName = await registerEpsg(epsgCode);
			if (resolvedProjName) {
				bbox = transformBboxToWgs84(rawBbox, resolvedProjName);
			}
		}

		// オーバービュー情報を収集
		const imageCount = await tiff.getImageCount();
		const images = new Map<number, CogImage>([[0, { image: fullImage }]]);
		const masks = new Map<string, GeoTIFFImage>();
		const sizeKey = (image: GeoTIFFImage) => `${image.getWidth()}x${image.getHeight()}`;
		let overviews: CogMetadata['overviews'] = [];

		for (let i = 1; i < imageCount; i++) {
			const ovr = await tiff.getImage(i);
			if (ovr.fileDirectory.NewSubfileType & 4) {
				masks.set(sizeKey(ovr), ovr);
				continue;
			}
			const ovrW = ovr.getWidth();
			const ovrH = ovr.getHeight();
			if (ovrW < fullWidth && ovrH < fullHeight && ovr.getSamplesPerPixel() === numBands) {
				images.set(i, { image: ovr });
				overviews.push({ index: i, width: ovrW, height: ovrH });
			}
		}
		for (const source of images.values()) source.mask = masks.get(sizeKey(source.image));
		// フル解像度にマスクがある場合、対応するマスクのない縮小画像は使わない。
		// 異なる解像度のマスクを流用すると境界で有効画素がずれるため、元画像へ戻す。
		if (images.get(0)!.mask) {
			overviews = overviews.filter(overview => images.get(overview.index)!.mask);
		}
		overviews.sort((a, b) => b.width - a.width);

		// ズームレベル計算
		const fullDpp = cogDegreesPerPixel(bbox, fullWidth);
		const maxZoom = Math.min(22, Math.ceil(Math.log2(360 / (fullDpp * 256))));
		const lowestOvr = overviews[overviews.length - 1];
		const lowestDpp = lowestOvr ? cogDegreesPerPixel(bbox, lowestOvr.width) : fullDpp;
		const minZoom = Math.max(0, Math.floor(Math.log2(360 / (lowestDpp * 256))));

		// サンプルmin/max（最小オーバービューまたはフル解像度が小さければそれ自体から）
		const sampleSource = images.get(lowestOvr?.index ?? 0)!;
		const sampleImage = sampleSource.image;
		// 縮小画像がない/大きい場合も、サムネイルのために全画素を読まない。
		const sampleWidth = Math.min(512, sampleImage.getWidth());
		const sampleHeight = Math.min(512, sampleImage.getHeight());
		const sampleLeft = Math.floor((sampleImage.getWidth() - sampleWidth) / 2);
		const sampleTop = Math.floor((sampleImage.getHeight() - sampleHeight) / 2);
		const sampleRasters = await readMaskedBands(sampleSource, {
			window: [sampleLeft, sampleTop, sampleLeft + sampleWidth, sampleTop + sampleHeight],
			width: sampleWidth,
			height: sampleHeight
		});
		const sampleRanges: CogMetadata['sampleRanges'] = [];
		for (let i = 0; i < numBands; i++) {
			const band = sampleRasters[i];
			sampleRanges.push(getMinMax(band, nodata));
		}

		// COG内部タイルサイズ（256 or 512）
		const cogTileWidth = fullImage.getTileWidth();
		const tileSize: 256 | 512 = cogTileWidth >= 512 ? 512 : 256;

		const metadata: CogMetadata = {
			fullWidth,
			fullHeight,
			numBands,
			nodata,
			bbox,
			overviews,
			minZoom,
			maxZoom,
			sampleRanges,
			tileSize
		};

		connections.set(entryId, {
			tiff,
			images,
			metadata,
			nativeBbox,
			projName: resolvedProjName
		});

		const sampleBands: ArrayLike<number>[] = [];
		for (let i = 0; i < numBands; i++) {
			sampleBands.push(sampleRasters[i]);
		}

		return { metadata, sampleBands, sampleWidth, sampleHeight };
	},

	/**
	 * タイル座標に対応するラスターデータを読み取る
	 * 投影座標系の場合は三角形メッシュによるリプロジェクション情報も返す
	 */
	readTile: async (
		entryId: string,
		z: number,
		x: number,
		y: number,
		tileSize = 256
	): Promise<TileResult | null> => {
		const conn = connections.get(entryId);
		if (!conn) return null;

		const { bbox } = conn.metadata;
		const { nativeBbox, projName } = conn;

		// タイルの経緯度範囲
		const tileLonMin = tileToLon(x, z);
		const tileLonMax = tileToLon(x + 1, z);
		const tileLatMax = tileToLat(y, z);
		const tileLatMin = tileToLat(y + 1, z);

		// COGのWGS84 bboxと交差しない場合はnull
		if (
			tileLonMax <= bbox[0]
			|| tileLonMin >= bbox[2]
			|| tileLatMax <= bbox[1]
			|| tileLatMin >= bbox[3]
		) {
			return null;
		}

		// LRUキャッシュ確認
		const cacheKey = `${entryId}_${z}_${x}_${y}_${tileSize}`;
		const cached = tileCacheGet(cacheKey);
		if (cached) return cached;

		// ズームレベルに最適なオーバービューを選択
		const source = selectOverviewForZoom(conn, z, tileSize);
		const { image } = source;
		const imgWidth = image.getWidth();
		const imgHeight = image.getHeight();

		const targetExtent: [number, number, number, number] = [
			tileLonMin,
			tileLatMin,
			tileLonMax,
			tileLatMax
		];

		// 経緯度のCOGもWebメルカトルへ変換し、切り出し範囲の位置を保持する。
		const { triangles, sourceExtent } = buildTriangulation(targetExtent, projName, [
			tileSize,
			tileSize
		]);

		// ソース範囲をピクセルウィンドウに変換
		const cogXRange = nativeBbox[2] - nativeBbox[0];
		const cogYRange = nativeBbox[3] - nativeBbox[1];

		const pxLeft = Math.floor(((sourceExtent[0] - nativeBbox[0]) / cogXRange) * imgWidth);
		const pxRight = Math.ceil(((sourceExtent[2] - nativeBbox[0]) / cogXRange) * imgWidth);
		const pxTop = Math.floor(((nativeBbox[3] - sourceExtent[3]) / cogYRange) * imgHeight);
		const pxBottom = Math.ceil(((nativeBbox[3] - sourceExtent[1]) / cogYRange) * imgHeight);

		const winLeft = Math.max(0, pxLeft);
		const winTop = Math.max(0, pxTop);
		const winRight = Math.min(imgWidth, pxRight);
		const winBottom = Math.min(imgHeight, pxBottom);

		const winWidth = winRight - winLeft;
		const winHeight = winBottom - winTop;
		if (winWidth <= 0 || winHeight <= 0) return null;

		// ソーステクスチャのサイズ（タイルサイズに近い解像度を確保）
		const srcSize = Math.min(tileSize * 2, Math.max(winWidth, winHeight));
		const srcWidth = Math.min(srcSize, winWidth);
		const srcHeight = Math.min(srcSize, winHeight);

		const bands = await readMaskedBands(source, {
			window: [winLeft, winTop, winRight, winBottom],
			width: srcWidth,
			height: srcHeight
		});

		// 三角形のソース座標をテクスチャUV (0-1) に変換
		const actualLeft = nativeBbox[0] + (winLeft / imgWidth) * cogXRange;
		const actualRight = nativeBbox[0] + (winRight / imgWidth) * cogXRange;
		const actualTop = nativeBbox[3] - (winTop / imgHeight) * cogYRange;
		const actualBottom = nativeBbox[3] - (winBottom / imgHeight) * cogYRange;
		const actXRange = actualRight - actualLeft;
		const actYRange = actualTop - actualBottom;

		const uvTriangles: Triangle[] = triangles.map((tri) => ({
			target: tri.target,
			source: tri.source.map(([sx, sy]) => [
				(sx - actualLeft) / actXRange,
				(actualTop - sy) / actYRange // Y反転（テクスチャは上が0）
			]) as [number, number][]
		}));

		const result = { bands, srcWidth, srcHeight, triangles: uvTriangles };

		tileCacheSet(cacheKey, result);
		return result;
	},

	readViewport: async (
		entryId: string,
		targetExtent: [number, number, number, number],
		targetWidth: number,
		targetHeight: number
	): Promise<TileResult | null> => {
		const conn = connections.get(entryId);
		if (!conn) return null;

		const { bbox } = conn.metadata;
		const { nativeBbox, projName } = conn;

		if (
			targetExtent[2] <= bbox[0]
			|| targetExtent[0] >= bbox[2]
			|| targetExtent[3] <= bbox[1]
			|| targetExtent[1] >= bbox[3]
		) {
			return null;
		}

		const lonSpan = Math.max(1e-9, targetExtent[2] - targetExtent[0]);
		const latSpan = Math.max(1e-9, targetExtent[3] - targetExtent[1]);
		const targetDpp = Math.max(
			lonSpan / Math.max(targetWidth, 1),
			latSpan / Math.max(targetHeight, 1)
		);
		const source = selectOverviewForResolution(conn, targetDpp);
		const { image } = source;
		const imgWidth = image.getWidth();
		const imgHeight = image.getHeight();

		const { triangles, sourceExtent } = buildTriangulation(targetExtent, projName, [
			targetWidth,
			targetHeight
		]);
		const cogXRange = nativeBbox[2] - nativeBbox[0];
		const cogYRange = nativeBbox[3] - nativeBbox[1];

		const pxLeft = Math.floor(((sourceExtent[0] - nativeBbox[0]) / cogXRange) * imgWidth);
		const pxRight = Math.ceil(((sourceExtent[2] - nativeBbox[0]) / cogXRange) * imgWidth);
		const pxTop = Math.floor(((nativeBbox[3] - sourceExtent[3]) / cogYRange) * imgHeight);
		const pxBottom = Math.ceil(((nativeBbox[3] - sourceExtent[1]) / cogYRange) * imgHeight);

		const winLeft = Math.max(0, pxLeft);
		const winTop = Math.max(0, pxTop);
		const winRight = Math.min(imgWidth, pxRight);
		const winBottom = Math.min(imgHeight, pxBottom);
		const winWidth = winRight - winLeft;
		const winHeight = winBottom - winTop;
		if (winWidth <= 0 || winHeight <= 0) return null;

		const bands = await readMaskedBands(source, {
			window: [winLeft, winTop, winRight, winBottom],
			width: targetWidth,
			height: targetHeight
		});

		const actualLeft = nativeBbox[0] + (winLeft / imgWidth) * cogXRange;
		const actualRight = nativeBbox[0] + (winRight / imgWidth) * cogXRange;
		const actualTop = nativeBbox[3] - (winTop / imgHeight) * cogYRange;
		const actualBottom = nativeBbox[3] - (winBottom / imgHeight) * cogYRange;
		const actXRange = Math.max(1e-9, actualRight - actualLeft);
		const actYRange = Math.max(1e-9, actualTop - actualBottom);

		const uvTriangles: Triangle[] = triangles.map((tri) => ({
			target: tri.target,
			source: tri.source.map(([sx, sy]) => [
				(sx - actualLeft) / actXRange,
				(actualTop - sy) / actYRange
			]) as [number, number][]
		}));

		return {
			bands,
			srcWidth: targetWidth,
			srcHeight: targetHeight,
			triangles: uvTriangles
		};
	},

	/** メタデータを取得 */
	getMetadata: (entryId: string): CogMetadata | null => {
		return connections.get(entryId)?.metadata ?? null;
	},

	/** 接続を解除（タイルキャッシュもクリア） */
	unregister: (entryId: string): void => {
		connections.delete(entryId);
		// 該当entryのキャッシュを削除
		for (const key of tileCache.keys()) {
			if (key.startsWith(`${entryId}_`)) tileCache.delete(key);
		}
	},

	/** 登録済みか確認 */
	has: (entryId: string): boolean => connections.has(entryId)
};
