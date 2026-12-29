import { createGeoArrowEntry } from '$routes/map/data/entries/model';
import { createVectorParts } from '$routes/map/utils/vector3d/geometry';
import { Field, FixedSizeList, Float64, List, Struct, Table, vectorFromArray } from 'apache-arrow';
import { describe, expect, it } from 'vitest';
import { geoArrowTableToGeoJson, getGeoArrowBounds, getGeoArrowGeometryTypes } from './geometry';

const pointType = new FixedSizeList(3, new Field('value', new Float64(), false));
const makeTable = (extension: string, vector: import('apache-arrow').Vector) => {
	const table = new Table({ geometry: vector });
	table.schema.fields[0].metadata.set('ARROW:extension:name', `geoarrow.${extension}`);
	return table;
};
describe('Arrowから描画用の座標へ変換', () => {
	it('interleaved XYZの高さを3Dだけに残し、欠損行を除外する', () => {
		const table = makeTable(
			'point',
			vectorFromArray([[1, 2, 10], null, [3, 4, 20]], pointType)
		);
		expect(getGeoArrowGeometryTypes(table)).toEqual(['Point']);
		expect(getGeoArrowBounds(table, 'Point')).toEqual([1, 2, 3, 4]);
		expect(geoArrowTableToGeoJson(table, 'Point').features[0].geometry).toEqual({
			type: 'Point',
			coordinates: [1, 2]
		});
		const data = geoArrowTableToGeoJson(table, 'Point', true);
		expect(data.features.map(f => f.geometry)).toEqual([{
			type: 'Point',
			coordinates: [1, 2, 10]
		}, { type: 'Point', coordinates: [3, 4, 20] }]);
		expect(data.features.map(f => f.id)).toEqual([0, 2]);
		const entry = createGeoArrowEntry('test-arrow', table, 'Point', [1, 2, 3, 4]);
		const parts = createVectorParts(entry);
		expect(parts.map(p => p.geometry.getAttribute('position').getZ(0))).toEqual([10, 20]);
		parts.forEach(part => part.geometry.dispose());
	});
	it('separated XYZのStructを読む', () => {
		const type = new Struct(['x', 'y', 'z'].map(name => new Field(name, new Float64(), false)));
		const table = makeTable('point', vectorFromArray([{ x: 1, y: 2, z: 30 }], type));
		expect(geoArrowTableToGeoJson(table, 'Point', true).features[0].geometry).toEqual({
			type: 'Point',
			coordinates: [1, 2, 30]
		});
	});
	it('複数行のネストした座標を混ぜずに読む', () => {
		const type = new List(new Field('points', pointType, true));
		const table = makeTable(
			'linestring',
			vectorFromArray([[[1, 1, 10], [2, 2, 20]], [[3, 3, 30], [4, 4, 40]]], type)
		);
		expect(geoArrowTableToGeoJson(table, 'LineString', true).features.map(f => f.geometry))
			.toEqual([
				{ type: 'LineString', coordinates: [[1, 1, 10], [2, 2, 20]] },
				{ type: 'LineString', coordinates: [[3, 3, 30], [4, 4, 40]] }
			]);
	});
});
