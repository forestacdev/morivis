import { NOTO_2024_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_DEM_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterDemStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterDemStyle> = {
	id: 'noto_2024_henka',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/henka_17/{z}/{x}/{y}.png'
	},
	metaData: {
		name: '能登地域（2024年） 地形変化量',
		sourceDataName: '林野庁・地形変化量データ（PNG標高タイル/能登地域2024）',
		description:
			'令和6年能登半島地震の発災前後の航空レーザ測量データから算出した、鉛直方向の地形変化量をメートル単位で表すタイル。地殻変動の補正や計測・処理に伴うノイズを踏まえ、大局的な地形変化の把握に利用できる。',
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
	interaction: { clickable: true },
	style: {
		...DEFAULT_RASTER_DEM_STYLE,
		visualization: {
			...DEFAULT_RASTER_DEM_STYLE.visualization,
			demType: 'gsi',
			uniformsData: {
				...DEFAULT_RASTER_DEM_STYLE.visualization.uniformsData,
				relief: { type: 'linear', min: -10, max: 10, colorMap: 'rdbu' }
			}
		}
	}
};

export default entry;
