import { describe, expect, it } from 'vitest';
import { createTestVector } from './__fixtures__/test-vector';
import { getGeoJsonColorProperties } from './color';
import { getVectorPartColor } from './material';

describe('3Dベクターの属性色', () => {
	it('面と線で属性色・短縮HEX・補助色を使い分ける', () => {
		const entry = createTestVector();
		entry.style.color = '#123456';
		entry.style.colorProperty = 'color';
		expect(getVectorPartColor(entry, { kind: 'fill', properties: { color: '#0F0' } })).toEqual([
			0,
			255,
			0,
			180
		]);
		expect(getVectorPartColor(entry, { kind: 'line', properties: { color: '#ff0000' } }))
			.toEqual([255, 0, 0, 220]);
		for (const properties of [null, {}, { color: 'invalid' }, { color: 42 }]) {
			expect(getVectorPartColor(entry, { kind: 'fill', properties })).toEqual([
				18,
				52,
				86,
				180
			]);
		}
		entry.style.colorProperty = undefined;
		expect(getVectorPartColor(entry, { kind: 'fill', properties: { color: '#0f0' } })).toEqual([
			18,
			52,
			86,
			180
		]);
	});
	it('有効な色を持つ属性だけを選択肢にする', () => {
		expect(
			getGeoJsonColorProperties({
				features: [{ properties: { color: '#f00', name: 'test-mesh' } }, {
					properties: { alternate: '#123456', invalid: '#xyz' }
				}, { properties: null }]
			})
		).toEqual(['alternate', 'color']);
	});
});
