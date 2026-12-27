import { MIYAGI_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_DEM_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterDemStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterDemStyle> = {
	id: 'miyagi_dem',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/dem_04/{z}/{x}/{y}.png'
	},
	metaData: {
		name: '宮城県 数値標高データ',
		sourceDataName: '宮城県・DEM（PNG標高タイル）（林野庁加工）',
		description:
			'宮城県の数値標高モデルをPNG標高タイルに加工したデータ。標高の確認や傾斜・陰影などの地形表現に利用できる。',
		attribution: '宮城県_林野庁加工',
		location: '宮城県',
		tags: ['DEM', '地形'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: MIYAGI_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-miyagi-maptiles',
		xyzImageTile: { x: 14596, y: 6298, z: 14 }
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
