import { MIYAGI_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_BASEMAP_INTERACTION } from '$routes/map/data/entries/raster/_interaction';
import { DEFAULT_RASTER_BASEMAP_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterBaseMapStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterBaseMapStyle> = {
	id: 'miyagi_topography',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/topography_04/{z}/{x}/{y}.webp'
	},
	metaData: {
		name: '宮城県 微地形表現図（パスコ）',
		sourceDataName: '宮城県・微地形表現図（パスコ）（林野庁加工）',
		description:
			'宮城県の傾斜量と標高値乖離度から地形を表現した、PLANET MAPによる微地形表現図のタイル。尾根や谷、斜面などの地形判読に利用できる。',
		attribution: '宮城県_林野庁加工',
		location: '宮城県',
		tags: ['地形', '微地形図'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: MIYAGI_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-miyagi-maptiles',
		xyzImageTile: { x: 14596, y: 6298, z: 14 }
	},
	interaction: { ...DEFAULT_RASTER_BASEMAP_INTERACTION },
	style: {
		...DEFAULT_RASTER_BASEMAP_STYLE
	}
};

export default entry;
