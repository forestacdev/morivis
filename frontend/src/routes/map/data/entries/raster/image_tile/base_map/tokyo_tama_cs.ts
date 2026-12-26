import { TOKYO_TAMA_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_BASEMAP_INTERACTION } from '$routes/map/data/entries/raster/_interaction';
import { DEFAULT_RASTER_BASEMAP_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterBaseMapStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterBaseMapStyle> = {
	id: 'tokyo_tama_cs',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/csmap_13/{z}/{x}/{y}.webp'
	},
	metaData: {
		name: '東京都 多摩地域 CS立体図',
		sourceDataName: '東京都・CS立体図（多摩地域）（林野庁加工）',
		description:
			'東京都多摩地域の地形をCS立体図で表現したラスタタイル。配信範囲内の尾根や谷などの地形判読に利用できる。',
		attribution: '東京都_林野庁加工',
		location: '東京都',
		tags: ['地形', '微地形図'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: TOKYO_TAMA_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-tokyo-maptiles',
		xyzImageTile: { x: 14524, y: 6447, z: 14 }
	},
	interaction: { ...DEFAULT_RASTER_BASEMAP_INTERACTION },
	style: {
		...DEFAULT_RASTER_BASEMAP_STYLE
	}
};

export default entry;
