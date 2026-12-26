import { YAMANASHI_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_DEM_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterDemStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterDemStyle> = {
	id: 'yamanashi_dem',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/dem_19/{z}/{x}/{y}.png'
	},
	metaData: {
		name: '山梨県 数値標高データ',
		sourceDataName: '山梨県・DEM（PNG標高タイル）（林野庁加工）',
		description:
			'山梨県の数値標高モデルを地理院方式のPNG標高タイルに加工したデータ。標高の確認や傾斜・陰影などの地形表現に利用できる。',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-yamanashi-maptiles',
		attribution: '山梨県_林野庁加工',
		location: '山梨県',
		tags: ['DEM', '地形', '0.5m解像度'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: YAMANASHI_BBOX,
		xyzImageTile: { x: 14486, y: 6449, z: 14 }
	},
	interaction: {
		clickable: true
	},
	style: {
		...DEFAULT_RASTER_DEM_STYLE,
		visualization: {
			...DEFAULT_RASTER_DEM_STYLE.visualization,
			demType: 'gsi'
		}
	}
};

export default entry;
