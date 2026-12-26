import { TOYAMA_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_BASEMAP_INTERACTION } from '$routes/map/data/entries/raster/_interaction';
import { DEFAULT_RASTER_BASEMAP_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterBaseMapStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterBaseMapStyle> = {
	id: 'toyama_ls_standtype',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/ls_standtype_16/{z}/{x}/{y}.webp'
	},
	metaData: {
		name: '富山県 林相識別図',
		sourceDataName: '富山県・林相識別図（林野庁加工）',
		description:
			'富山県の航空レーザ測量成果から作成した林相識別図のタイル。樹種や樹冠形状の特徴を読み取る際に利用できる。',
		attribution: '富山県_林野庁加工',
		location: '富山県',
		tags: ['森林', '林相図', 'レーザ林相図'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: TOYAMA_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-toyama-maptiles',
		xyzImageTile: { x: 14438, y: 6402, z: 14 }
	},
	interaction: { ...DEFAULT_RASTER_BASEMAP_INTERACTION },
	style: {
		...DEFAULT_RASTER_BASEMAP_STYLE
	}
};

export default entry;
