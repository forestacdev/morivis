import { LZ4Compression, ZstdCompression } from '@loaders.gl/compression';
import { type Table, tableFromIPC } from 'apache-arrow';
import { CompressionType } from 'apache-arrow/fb/compression-type';
import { compressionRegistry } from 'apache-arrow/ipc/compression/registry';
import lz4js from 'lz4js';
import { ZstdCodec } from 'zstd-codec';
import { getGeoArrowGeometryTypes } from './geometry';

import type { VectorEntryGeometryType } from '$routes/map/data/types/vector';

export interface GeoArrowReadResult {
	table: Table;
	geometryTypes: VectorEntryGeometryType[];
}

let arrowCodecInitializationPromise: Promise<void> | null = null;

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer =>
	bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

const ensureArrowCompressionCodecs = async () => {
	if (arrowCodecInitializationPromise) {
		return arrowCodecInitializationPromise;
	}

	arrowCodecInitializationPromise = (async () => {
		if (!compressionRegistry.get(CompressionType.LZ4_FRAME)) {
			const lz4Compression = new LZ4Compression({ modules: { lz4js } });
			await lz4Compression.preload({ modules: { lz4js } });
			compressionRegistry.set(CompressionType.LZ4_FRAME, {
				decode: (bytes: Uint8Array) =>
					new Uint8Array(lz4Compression.decompressSync(toArrayBuffer(bytes)))
			});
		}

		if (!compressionRegistry.get(CompressionType.ZSTD)) {
			const zstdCompression = new ZstdCompression({
				modules: { 'zstd-codec': ZstdCodec }
			});
			await zstdCompression.preload({ modules: { 'zstd-codec': ZstdCodec } });
			compressionRegistry.set(CompressionType.ZSTD, {
				decode: (bytes: Uint8Array) =>
					new Uint8Array(zstdCompression.decompressSync(toArrayBuffer(bytes)))
			});
		}
	})();

	return arrowCodecInitializationPromise;
};

export { geoArrowTableToGeoJson, getGeoArrowBounds } from './geometry';

export const geoArrowFileToTable = async (file: File): Promise<GeoArrowReadResult> => {
	await ensureArrowCompressionCodecs();

	const buffer = await file.arrayBuffer();
	const table = tableFromIPC(new Uint8Array(buffer));
	const geometryTypes = getGeoArrowGeometryTypes(table);

	if (geometryTypes.length === 0) {
		throw new Error('GeoArrow geometry 列が見つかりませんでした');
	}

	return {
		table,
		geometryTypes
	};
};
