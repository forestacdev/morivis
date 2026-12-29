import type { GeoTIFF } from 'geotiff';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTestMaskedCog, type TestCogImage } from './__fixtures__/test-masked-cog';
import { CogTileManager } from './cog_tile_manager';
import { fromArrayBuffer, fromUrl } from './reader';

vi.mock('./reader', async importOriginal => ({
	...await importOriginal<typeof import('./reader')>(),
	fromUrl: vi.fn()
}));
vi.mock('$routes/map/utils/platform/request', () => ({ resolveCogProxyUrl: (url: string) => url }));

const entryId = 'test-cog-mask';
let tiff: GeoTIFF | undefined;
afterEach(async () => {
	CogTileManager.unregister(entryId);
	await tiff?.close();
	vi.restoreAllMocks();
});

const register = async (images: TestCogImage[], nodata?: number) => {
	tiff = await fromArrayBuffer(createTestMaskedCog(images, nodata));
	// getImageは毎回別のインスタンスを返すため、読込失敗の注入と呼び出し確認用に固定する。
	const decodedImages = await Promise.all(images.map((_, index) => tiff!.getImage(index)));
	vi.spyOn(tiff, 'getImage').mockImplementation(async (index = 0) => decodedImages[index]);
	vi.mocked(fromUrl).mockResolvedValue(tiff);
	return CogTileManager.register(entryId, 'https://test-cog.invalid/test-mask.tif');
};

// 縮小画像のサイズ順とIFD順を意図的に変え、間にマスクを挟む。
const interleavedImages: TestCogImage[] = [
	{ size: 64, bands: [[40, 41, 42, 43]] },
	{ size: 64, mask: true, bands: [[0, 1, 1, 1]] },
	{ size: 16, bands: [[0, 250, 7, 255]] },
	{ size: 16, mask: true, bands: [[1, 0, 1, 1]] },
	{ size: 32, bands: [[20, 21, 22, 23]] },
	{ size: 32, mask: true, bands: [[1, 1, 0, 1]] }
];

describe('COG内部マスクとIFD番号', () => {
	it('マスクを縮小画像から除外し、最小のデータ画像でプレビューと範囲を取得する', async () => {
		const result = await register(interleavedImages, 255);
		expect(result.metadata.overviews).toEqual([
			{ index: 4, width: 32, height: 32 },
			{ index: 2, width: 16, height: 16 }
		]);
		expect([result.sampleWidth, result.sampleHeight]).toEqual([16, 16]);
		expect(Array.from(result.sampleBands[0]).slice(0, 4)).toEqual([0, NaN, 7, 255]);
		expect(result.metadata.sampleRanges).toEqual([{ min: 0, max: 7 }]);
		expect(result.metadata.nodata).toBe(255);
		// マスク反映でデコーダーの元画素を書き換えていない。
		const raw = await (await tiff!.getImage(2)).readRasters();
		expect(Array.from(raw[0] as Uint8Array).slice(0, 4)).toEqual([0, 250, 7, 255]);
	});

	it.each([
		{ size: 64, expected: [NaN, 41, 42, 43] },
		{ size: 32, expected: [20, 21, NaN, 23] },
		{ size: 16, expected: [0, NaN, 7, 255] }
	])('viewport解像度$sizeで元のIFD番号と対応マスクを使う', async ({ size, expected }) => {
		await register(interleavedImages);
		const result = await CogTileManager.readViewport(entryId, [0, 0, 16, 16], size, size);
		expect(Array.from(result!.bands[0]).slice(0, 4)).toEqual(expected);
	});

	it('タイル取得とキャッシュにもマスクを適用する', async () => {
		await register(interleavedImages);
		const coarse = await CogTileManager.readTile(entryId, 2, 2, 1, 16);
		expect(Array.from(coarse!.bands[0]).slice(0, 4)).toEqual([0, NaN, 7, 255]);
		expect(await CogTileManager.readTile(entryId, 2, 2, 1, 16)).toBe(coarse);
		const fine = await CogTileManager.readTile(entryId, 2, 2, 1, 512);
		expect(Array.from(fine!.bands[0]).slice(0, 4)).toEqual([NaN, 41, 42, 43]);
	});

	it('切り出しと拡大時もデータ画素とマスクの位置を一致させる', async () => {
		await register([
			{ size: 16, bands: [[10, 20, 30, 40]] },
			{ size: 16, mask: true, bands: [[1, 0, 1, 1]] }
		]);
		const result = await CogTileManager.readViewport(entryId, [1, 0, 5, 16], 8, 16);
		expect(Array.from(result!.bands[0]).slice(0, 8)).toEqual([NaN, 30, 30, 40, 40, 10, 10, 10]);
	});

	it('RGBの全バンドに同じマスクを適用し、有効なゼロは維持する', async () => {
		const result = await register([
			{ size: 16, bands: [[0, 250, 7, 8], [1, 250, 9, 10], [2, 250, 11, 12]] },
			{ size: 16, mask: true, bands: [[1, 0, 1, 1]] }
		]);
		expect(result.sampleBands.map(band => Array.from(band).slice(0, 4))).toEqual([
			[0, NaN, 7, 8],
			[1, NaN, 9, 10],
			[2, NaN, 11, 12]
		]);
		expect(result.metadata.sampleRanges).toEqual([
			{ min: 0, max: 8 },
			{ min: 1, max: 10 },
			{ min: 2, max: 12 }
		]);
		const viewport = await CogTileManager.readViewport(entryId, [0, 0, 16, 16], 16, 16);
		expect(viewport!.bands).toEqual(result.sampleBands);
	});

	it('対応する縮小マスクがない場合はマスクのある元画像を使う', async () => {
		const result = await register(interleavedImages.slice(0, 3));
		expect(result.metadata.overviews).toEqual([]);
		expect(result.sampleWidth).toBe(64);
		expect(Array.from(result.sampleBands[0]).slice(0, 4)).toEqual([NaN, 41, 42, 43]);
		const overview = await tiff!.getImage(2);
		const readOverview = vi.spyOn(overview, 'readRasters');
		const viewport = await CogTileManager.readViewport(entryId, [0, 0, 16, 16], 16, 16);
		expect(Array.from(viewport!.bands[0]).every(Number.isNaN)).toBe(true);
		expect(readOverview).not.toHaveBeenCalled();
	});

	it('全画素が無効な場合は有限の既定範囲を返す', async () => {
		const result = await register([
			{ size: 16, bands: [[5]] },
			{ size: 16, mask: true, bands: [[0]] }
		]);
		expect(Array.from(result.sampleBands[0]).every(Number.isNaN)).toBe(true);
		expect(result.metadata.sampleRanges).toEqual([{ min: 0, max: 1 }]);
	});

	it('マスク反映時に64bit画素とNoDataを丸めない', async () => {
		const result = await register([
			{ size: 16, float64: true, bands: [[0.1, 100, 0.2, 999.1]] },
			{ size: 16, mask: true, bands: [[1, 0, 1, 1]] }
		], 999.1);
		expect(Array.from(result.sampleBands[0]).slice(0, 4)).toEqual([0.1, NaN, 0.2, 999.1]);
		expect(result.metadata.sampleRanges).toEqual([{ min: 0.1, max: 0.2 }]);
	});

	it('マスクのないCOGはゼロを含めて従来の画素値を返す', async () => {
		const result = await register(interleavedImages.filter(image => !image.mask));
		expect(result.sampleBands[0]).toBeInstanceOf(Uint8Array);
		expect(Array.from(result.sampleBands[0]).slice(0, 4)).toEqual([0, 250, 7, 255]);
		expect(result.metadata.sampleRanges).toEqual([{ min: 0, max: 255 }]);
	});

	it('マスクの読込失敗を透明領域のない成功結果として扱わない', async () => {
		await register(interleavedImages);
		vi.spyOn(await tiff!.getImage(3), 'readRasters').mockRejectedValue(
			new Error('test-mask-read')
		);
		await expect(CogTileManager.readViewport(entryId, [0, 0, 16, 16], 16, 16))
			.rejects.toThrow('test-mask-read');
	});
});
