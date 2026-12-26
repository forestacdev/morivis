import { MIYAGI_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_BASEMAP_INTERACTION } from '$routes/map/data/entries/raster/_interaction';
import { DEFAULT_RASTER_BASEMAP_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterBaseMapStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterBaseMapStyle> = {
	id: 'miyagi_cs',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/csmap_04/{z}/{x}/{y}.webp'
	},
	metaData: {
		name: '宮城県 CS立体図',
		sourceDataName: '宮城県・微地形表現図（CS立体図）（林野庁加工）',
		description:
			'宮城県の地形をCS立体図で表現したラスタタイル。配信範囲内の尾根や谷などの地形判読に利用できる。',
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
