export interface TestCogImage {
	/** タイル辺長。fixtureでは16の倍数を使う。 */
	size: number;
	mask?: boolean;
	/** マスク以外の画素型。既定はUInt8。 */
	float64?: boolean;
	/** バンドごとの架空値。各行でこの並びを繰り返す。 */
	bands: number[][];
}

/** データIFDと1bitマスクIFDを任意の順番に並べる、非圧縮の架空TIFF。 */
export const createTestMaskedCog = (images: TestCogImage[], nodata?: number): ArrayBuffer => {
	const pixelStart = 64 * 1024;
	const sizes = images.map(image =>
		image.size ** 2 * (image.mask ? 1 / 8 : image.bands.length * (image.float64 ? 8 : 1))
	);
	const buffer = new ArrayBuffer(pixelStart + sizes.reduce((sum, size) => sum + size, 0));
	const bytes = new Uint8Array(buffer);
	const view = new DataView(buffer);
	const put16 = (offset: number, value: number) => view.setUint16(offset, value, true);
	const put32 = (offset: number, value: number) => view.setUint32(offset, value, true);
	put16(0, 0x4949);
	put16(2, 42);
	put32(4, 8);
	let pixelOffset = pixelStart;
	images.forEach((image, index) => {
		const { size, mask, bands } = image;
		const offset = 8 + index * 512;
		const reduced = size < images[0].size;
		const tags = [
			[254, 4, 1, (reduced ? 1 : 0) | (mask ? 4 : 0)],
			[256, 4, 1, size],
			[257, 4, 1, size],
			[258, 3, bands.length, mask ? 1 : image.float64 ? 64 : 8],
			[259, 3, 1, 1],
			[262, 3, 1, mask ? 4 : bands.length === 3 ? 2 : 1],
			[277, 3, 1, bands.length],
			[284, 3, 1, 1],
			[322, 4, 1, size],
			[323, 4, 1, size],
			[324, 4, 1, pixelOffset],
			[325, 4, 1, sizes[index]],
			[339, 3, bands.length, image.float64 ? 3 : 1],
			...(index === 0
				? [[33550, 12, 3, offset + 320], [33922, 12, 6, offset + 344], [
					34735,
					3,
					8,
					offset + 392
				]]
				: [])
		];
		const nodataBytes = new TextEncoder().encode(`${nodata}\0`);
		if (index === 0 && nodata !== undefined) {
			tags.push([42113, 2, nodataBytes.length, offset + 432]);
		}
		tags.sort((a, b) => a[0] - b[0]);
		put16(offset, tags.length);
		tags.forEach(([tag, type, count, value], i) => {
			const slot = offset + 2 + i * 12;
			put16(slot, tag);
			put16(slot + 2, type);
			put32(slot + 4, count);
			if ((tag === 258 || tag === 339) && count > 1) {
				const start = count * 2 <= 4 ? slot + 8 : offset + (tag === 258 ? 416 : 448);
				if (count * 2 > 4) put32(slot + 8, start);
				bands.forEach((_, band) => put16(start + band * 2, value));
			} else if (tag === 42113) {
				if (count > 4) put32(slot + 8, value);
				bytes.set(nodataBytes, count <= 4 ? slot + 8 : value);
			} else if (type === 3 && count === 1) put16(slot + 8, value);
			else put32(slot + 8, value);
		});
		put32(offset + 2 + tags.length * 12, index + 1 < images.length ? offset + 512 : 0);
		[16 / size, 16 / size, 0].forEach((v, i) => view.setFloat64(offset + 320 + i * 8, v, true));
		[0, 0, 0, 0, 16, 0].forEach((v, i) => view.setFloat64(offset + 344 + i * 8, v, true));
		[1, 1, 0, 1, 2048, 0, 1, 4326].forEach((v, i) => put16(offset + 392 + i * 2, v));
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				const pixel = y * size + x;
				if (mask) {
					if (bands[0][x % bands[0].length]) {
						bytes[pixelOffset + (pixel >> 3)] |= 1 << (7 - pixel % 8);
					}
				} else {
					bands.forEach((values, band) => {
						const position = pixel * bands.length + band;
						const value = values[x % values.length];
						if (image.float64) view.setFloat64(pixelOffset + position * 8, value, true);
						else bytes[pixelOffset + position] = value;
					});
				}
			}
		}
		pixelOffset += sizes[index];
	});
	return buffer;
};
