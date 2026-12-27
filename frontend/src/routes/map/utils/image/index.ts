import type { MorivisLayerEntry } from '$routes/map/data/types';

import { resolveRequestUrl } from '$routes/map/utils/platform/request';
import { generatePlaceholderImage } from './placeholder';
import { generatePmtilesImageUrl, getRasterImageUrl } from './raster';
import { generateVectorImageUrl } from './vector';

/** BlobURLかどうかを判定 */
const isBlobUrl = (url: string): boolean => url.startsWith('blob:');

/**   画像の管理クラス */
export class CoverImageManager {
	private static readonly MAX_SIZE = 100;
	private static images: Map<string, string> = new Map();

	private static revokeIfBlob(url: string): void {
		if (isBlobUrl(url)) {
			URL.revokeObjectURL(url);
		}
	}

	static add(id: string, url: string): void {
		if (this.images.has(id)) {
			console.warn(`Image with id ${id} already exists. Overwriting.`);
			// 既存のエントリを削除して最新の位置に移動
			this.images.delete(id);
		}

		// サイズ制限チェック
		if (this.images.size >= this.MAX_SIZE) {
			// 最も古いエントリ（最初のエントリ）を削除
			const oldestKey = this.images.keys().next().value;
			if (oldestKey) {
				const oldestUrl = this.images.get(oldestKey);
				this.images.delete(oldestKey);
				if (oldestUrl) {
					this.revokeIfBlob(oldestUrl);
				}
			}
		}

		this.images.set(id, url);
	}

	static get(id: string): string | undefined {
		const url = this.images.get(id);
		if (url) {
			// LRU: アクセスされたアイテムを最新位置に移動
			this.images.delete(id);
			this.images.set(id, url);
		}
		return url;
	}

	static has(id: string): boolean {
		return this.images.has(id);
	}

	static remove(id: string): void {
		const url = this.images.get(id);
		if (url) {
			this.revokeIfBlob(url);
			this.images.delete(id);
		} else {
			console.warn(`Image with id ${id} does not exist.`);
		}
	}

	static clear(): void {
		this.images.forEach((url) => {
			this.revokeIfBlob(url);
		});
		this.images.clear();
	}

	static export(id: string): void {
		const url = this.get(id);
		if (url) {
			const a = document.createElement('a');
			a.href = url;
			a.download = `${id}.webp`;
			a.click();
		}
	}

	// 追加のユーティリティメソッド
	static size(): number {
		return this.images.size;
	}

	static getAll(): Map<string, string> {
		return new Map(this.images);
	}
}

// TODO 不要になる可能性あり
export class TileProxy {
	static toProxyUrl(originalUrl: string): string {
		try {
			return resolveRequestUrl(originalUrl);
		} catch (error) {
			console.warn('Invalid URL:', originalUrl, error);
			return originalUrl;
		}
	}
}

/** カバー画像のURLを取得する関数 */
export const getCoverImageUrl = (_layerEntry: MorivisLayerEntry): string | undefined => {
	return _layerEntry.metaData.coverImage ?? undefined;
};

/** 地図画像のURLを取得する関数 */
export const getMapImageUrl = (_layerEntry: MorivisLayerEntry): string | undefined => {
	return _layerEntry.metaData.mapImage ?? undefined;
};

// getLayerImage関数
// TODO: クリーンアップ関数不要？
export interface ImageResult {
	url: string;
	/** 取得・生成に失敗した場合の代替画像。形式固有のアイコンとは区別する。 */
	failed?: boolean;
	cleanup?: () => void;
}

/**
 * レイヤーの画像URLを取得する関数
 * @param _layerEntry - レイヤーエントリ
 * @returns 画像URLまたはundefined
 */
export const getLayerImage = async (
	_layerEntry: MorivisLayerEntry
): Promise<ImageResult | undefined> => {
	if (!_layerEntry) {
		return undefined;
	}

	try {
		// 保存済み画像・モデルの文字サムネイルには詳細を読み込まない。
		// 動的な画像生成だけ、表示されたカードの entry を解決する。
		if (
			_layerEntry.metaData.needsLazyHydration && !_layerEntry.metaData.mapImage
			&& _layerEntry.type !== 'model'
		) {
			const { resolveMorivisLayerEntry } = await import('$routes/map/data/entries');
			_layerEntry = await resolveMorivisLayerEntry(_layerEntry.id) ?? _layerEntry;
		}
		if (_layerEntry.metaData.mapImage) {
			const url = getMapImageUrl(_layerEntry);
			return url ? { url } : undefined;
		} else if (_layerEntry.type !== 'vector' && _layerEntry.format.type === 'mbtiles') {
			return {
				url: generatePlaceholderImage('tiles')
			};
		} else if (_layerEntry.type === 'raster') {
			if (_layerEntry.format.type === 'image') {
				const url = await getRasterImageUrl(_layerEntry);
				if (url) return { url };
				return { url: generatePlaceholderImage('raster'), failed: true };
			} else if (_layerEntry.format.type === 'pmtiles') {
				const url = await generatePmtilesImageUrl(_layerEntry);
				if (url) return { url };
				return { url: generatePlaceholderImage('tiles'), failed: true };
			}
		} else if (_layerEntry.type === 'vector') {
			const url = await generateVectorImageUrl(_layerEntry);
			if (url) return { url };
			return { url: generatePlaceholderImage('vector'), failed: true };
		} else if (_layerEntry.type === 'model') {
			return {
				url: generatePlaceholderImage(
					_layerEntry.style.type === 'point-cloud'
						|| _layerEntry.style.type === 'gaussian-splat'
						? 'point-cloud'
						: 'model'
				)
			};
		}

		return undefined;
	} catch (error) {
		console.error('Error getting layer image:', error);
		const kind = _layerEntry.type === 'raster'
			? 'raster'
			: _layerEntry.type === 'vector'
			? 'vector'
			: _layerEntry.type === 'model'
			? 'model'
			: 'data';
		return { url: generatePlaceholderImage(kind), failed: true };
	}
};

// ImageBitmapをPNG形式でダウンロードする関数 ImageBitmap
export const downloadImageBitmapAsPNG = (imageBitmap: ImageBitmap, filename: string) => {
	// 1. canvasに描画
	const canvas = document.createElement('canvas');
	canvas.width = imageBitmap.width;
	canvas.height = imageBitmap.height;

	const ctx = canvas.getContext('2d');
	if (!ctx) return;

	ctx.drawImage(imageBitmap, 0, 0);

	// 2. PNGとしてBlob化して保存
	canvas.toBlob((blob) => {
		if (!blob) return;

		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		a.click();

		// クリーンアップ
		URL.revokeObjectURL(url);
	}, 'image/png');
};
