import { NOTO_2024_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_BASEMAP_INTERACTION } from '$routes/map/data/entries/raster/_interaction';
import { DEFAULT_RASTER_BASEMAP_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterBaseMapStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterBaseMapStyle> = {
	id: 'noto_2024_orthophoto',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/orthophoto_17/{z}/{x}/{y}.webp'
	},
	metaData: {
		name: '能登地域（2024年） 航空写真',
		sourceDataName: '林野庁・簡易オルソ画像（能登地域2024）',
		description:
			'2024年3〜4月に撮影された能登地域の空中写真を簡易オルソ画像に加工したタイル。森林や地表の状況を確認する際の背景地図として利用できる。',
		attribution: '林野庁',
		location: '石川県',
		tags: ['写真'],
		minZoom: 8,
		maxZoom: 17,
		tileSize: 256,
		bounds: NOTO_2024_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-orthophoto-noto2024',
		xyzImageTile: { x: 14422, y: 6365, z: 14 }
	},
	interaction: {
		...DEFAULT_RASTER_BASEMAP_INTERACTION
	},
	style: {
		...DEFAULT_RASTER_BASEMAP_STYLE
	}
};

export default entry;
