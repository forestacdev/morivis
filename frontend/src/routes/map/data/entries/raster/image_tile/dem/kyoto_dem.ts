import { KYOTO_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_DEM_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterDemStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterDemStyle> = {
	id: 'kyoto_dem',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/dem_26/{z}/{x}/{y}.png'
	},
	metaData: {
		name: '京都府 数値標高データ',
		sourceDataName: '京都府・DEM（PNG標高タイル）（林野庁加工）',
		description:
			'京都府の数値標高モデルをPNG標高タイルに加工したデータ。標高の確認や傾斜・陰影などの地形表現に利用できる。',
		attribution: '京都府_林野庁加工',
		location: '京都府',
		tags: ['DEM', '地形'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: KYOTO_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-kyoto-maptiles',
		xyzImageTile: { x: 14366, y: 6479, z: 14 }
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
