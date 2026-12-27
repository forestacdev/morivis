import { describe, expect, it, vi } from 'vitest';
import { createMapFontFaces } from './map-font-faces';

vi.mock('./map-font-faces.json', () => ({
	default: {
		'test-font': [
			{ url: 'fonts/test-common.woff2', 'unicode-range': ['U+41-43', 'U+61-63'] },
			{ url: 'fonts/test-extra.woff2', 'unicode-range': ['U+44-46'] }
		]
	}
}));
vi.mock('$routes/map/utils/platform/asset-path', () => ({
	resolveStaticAssetPath: (path: string) => `/test-base/${path}`
}));

describe('地図用の分割フォント設定', () => {
	it('公開先のbase pathと文字範囲・優先順を保持する', () => {
		expect(createMapFontFaces()).toEqual({
			'test-font': [
				{
					url: '/test-base/fonts/test-common.woff2',
					'unicode-range': ['U+41-43', 'U+61-63']
				},
				{ url: '/test-base/fonts/test-extra.woff2', 'unicode-range': ['U+44-46'] }
			]
		});
	});

	it('呼び出しごとの設定変更が次のスタイル生成に残らない', () => {
		const first = createMapFontFaces();
		const before = structuredClone(first);
		const faces = first['test-font'];
		if (!Array.isArray(faces)) throw new Error('test-type');
		faces[0]['unicode-range']?.push('U+47');
		expect(createMapFontFaces()).toEqual(before);
	});
});
