import { YAMANASHI_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_BASEMAP_INTERACTION } from '$routes/map/data/entries/raster/_interaction';
import { DEFAULT_RASTER_BASEMAP_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterBaseMapStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterBaseMapStyle> = {
	id: 'yamanashi_inyouzu',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/inyouzu_19/{z}/{x}/{y}.webp'
	},
	metaData: {
		name: '山梨県 陰陽図',
		sourceDataName: '山梨県・微地形表現図（陰陽図）マップタイル（林野庁加工）',
		description:
			'山梨県の微地形表現図（陰陽図）をタイル化した地図。尾根や谷などの地形判読に利用できる。',
		attribution: '山梨県_林野庁加工',
		location: '山梨県',
		tags: ['地形', '微地形図'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: YAMANASHI_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-yamanashi-maptiles',
		xyzImageTile: { x: 14486, y: 6449, z: 14 }
	},
	interaction: {
		...DEFAULT_RASTER_BASEMAP_INTERACTION
	},
	style: {
		...DEFAULT_RASTER_BASEMAP_STYLE
	}
};

export default entry;
