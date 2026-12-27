import { NOTO_2024_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_DEM_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterDemStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterDemStyle> = {
	id: 'noto_2024_dchm',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/dchm_17/{z}/{x}/{y}.png'
	},
	metaData: {
		name: '能登地域（2024年） 数値樹冠高データ',
		sourceDataName: '林野庁・DCHM（PNG標高タイル/能登地域2024）',
		description:
			'令和6年能登半島地震の発災後の航空レーザ測量データから作成した、0.5m解像度の数値樹冠高モデルのタイル。森林地域の樹冠高の分布を確認する際に利用できる。',
		attribution: '林野庁',
		location: '石川県',
		tags: ['森林', 'DCHM', '樹冠高', '0.5m解像度', '地震'],
		minZoom: 12,
		maxZoom: 18,
		tileSize: 256,
		bounds: NOTO_2024_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-dchm-noto2024',
		xyzImageTile: { x: 14422, y: 6365, z: 14 }
	},
	interaction: { clickable: true },
	style: {
		...DEFAULT_RASTER_DEM_STYLE,
		visualization: {
			...DEFAULT_RASTER_DEM_STYLE.visualization,
			demType: 'gsi',
			uniformsData: {
				...DEFAULT_RASTER_DEM_STYLE.visualization.uniformsData,
				relief: { type: 'linear', min: 0, max: 45, colorMap: 'viridis' }
			}
		}
	}
};

export default entry;
