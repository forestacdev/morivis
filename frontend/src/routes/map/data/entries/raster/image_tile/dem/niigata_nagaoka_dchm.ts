import { DEFAULT_RASTER_DEM_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterDemStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterDemStyle> = {
	id: 'dchm_niigata_nagaoka',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/dchm_15/{z}/{x}/{y}.png'
	},
	metaData: {
		name: '長岡地域（2024年） 数値樹冠高データ',
		sourceDataName: '林野庁・数値樹冠高モデルDCHM0.5m（長岡地域2024）',
		description:
			'2024年の航空レーザ測量データから作成した、長岡地域の0.5m解像度の数値樹冠高モデルのタイル。森林地域の樹冠高の分布を確認する際に利用できる。',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-dchm-nagaoka2024',
		attribution: '林野庁',
		tags: ['森林', 'DCHM', '樹冠高', '0.5m解像度'],
		location: '新潟県',
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		xyzImageTile: { x: 116178, y: 50794, z: 17 },
		bounds: [138.64292364, 37.17647753, 139.29837263, 37.71022825]
	},
	interaction: {
		clickable: true
	},
	style: {
		...DEFAULT_RASTER_DEM_STYLE,
		visualization: {
			...DEFAULT_RASTER_DEM_STYLE.visualization,
			demType: 'gsi',
			uniformsData: {
				...DEFAULT_RASTER_DEM_STYLE.visualization.uniformsData,
				relief: {
					type: 'linear',
					max: 45,
					min: 0,
					colorMap: 'viridis'
				}
			}
		}
	}
};

export default entry;
