import { NAGASAKI_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_BASEMAP_INTERACTION } from '$routes/map/data/entries/raster/_interaction';
import { DEFAULT_RASTER_BASEMAP_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterBaseMapStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterBaseMapStyle> = {
	id: 'nagasaki_rrim',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/rrim_42/{z}/{x}/{y}.webp'
	},
	metaData: {
		name: '長崎県 赤色立体地図・地形起伏図',
		sourceDataName: '長崎県・微地形表現図（赤色立体地図/地形起伏図）（林野庁加工）',
		description:
			'長崎県の航空レーザ測量成果を基にした赤色立体地図・地形起伏図のタイル。尾根や谷などの地形判読に利用できる。',
		attribution: '長崎県_林野庁加工',
		location: '長崎県',
		tags: ['地形', '微地形図', '赤色立体地図'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: NAGASAKI_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-nagasaki-maptiles',
		xyzImageTile: {
			x: 28182,
			y: 13162,
			z: 15
		}
	},
	interaction: { ...DEFAULT_RASTER_BASEMAP_INTERACTION },
	style: {
		...DEFAULT_RASTER_BASEMAP_STYLE
	}
};

export default entry;
