import { SHIGA_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_DEM_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterDemStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterDemStyle> = {
	id: 'shiga_dem',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/dem_25/{z}/{x}/{y}.png'
	},
	metaData: {
		name: '滋賀県 数値標高データ',
		sourceDataName: '滋賀県・DEM（PNG標高タイル）（林野庁加工）',
		description:
			'滋賀県の数値標高モデルをPNG標高タイルに加工したデータ。標高の確認や傾斜・陰影などの地形表現に利用できる。',
		attribution: '滋賀県_林野庁加工',
		location: '滋賀県',
		tags: ['DEM', '地形'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: SHIGA_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-shiga-maptiles',
		xyzImageTile: { x: 14397, y: 6479, z: 14 }
	},
	interaction: { clickable: true },
	style: {
		...DEFAULT_RASTER_DEM_STYLE,
		visualization: {
			...DEFAULT_RASTER_DEM_STYLE.visualization,
			demType: 'gsi'
		}
	}
};

export default entry;
