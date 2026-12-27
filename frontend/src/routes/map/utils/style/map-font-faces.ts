import type { StyleSpecification } from '$routes/map/utils/maplibre';
import { resolveStaticAssetPath } from '$routes/map/utils/platform/asset-path';
import fontFaces from './map-font-faces.json';

/** よく使う文字だけWOFF2で描画し、未収録の文字はstyleのglyphsへフォールバックする。 */
export const createMapFontFaces = (): NonNullable<StyleSpecification['font-faces']> =>
	Object.fromEntries(
		Object.entries(fontFaces).map(([name, faces]) => [
			name,
			faces.map(face => ({
				url: resolveStaticAssetPath(face.url),
				'unicode-range': [...face['unicode-range']]
			}))
		])
	);
