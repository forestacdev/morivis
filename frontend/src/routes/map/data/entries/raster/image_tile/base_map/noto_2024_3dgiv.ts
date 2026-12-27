import { NOTO_2024_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_BASEMAP_INTERACTION } from '$routes/map/data/entries/raster/_interaction';
import { DEFAULT_RASTER_BASEMAP_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterBaseMapStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterBaseMapStyle> = {
	id: 'noto_2024_3dgiv',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/3dgiv_17/{z}/{x}/{y}.webp'
	},
	metaData: {
		name: '能登地域（2024年） 3D-GIV',
		sourceDataName: '林野庁・3D-GIV（能登地域2024）',
		description:
			'令和6年能登半島地震の発災前後の地形変位を3D-GIVで可視化したラスタタイル。配信範囲内の地すべりなどの地形変動の判読に利用できる。',
		attribution: '林野庁',
		location: '石川県',
		tags: ['地形', '地震'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: NOTO_2024_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-henka-noto2024',
		xyzImageTile: { x: 14422, y: 6365, z: 14 }
	},
	interaction: { ...DEFAULT_RASTER_BASEMAP_INTERACTION },
	style: {
		...DEFAULT_RASTER_BASEMAP_STYLE
	}
};

export default entry;
