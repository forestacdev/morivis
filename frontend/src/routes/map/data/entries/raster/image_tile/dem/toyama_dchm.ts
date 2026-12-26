import { TOYAMA_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import { DEFAULT_RASTER_DEM_STYLE } from '$routes/map/data/entries/raster/_style';
import type { RasterDemStyle, RasterImageEntry } from '$routes/map/data/types/raster';

const entry: RasterImageEntry<RasterDemStyle> = {
	id: 'toyama_dchm',
	type: 'raster',
	format: {
		type: 'image',
		url: 'https://rinya-geospatial.com/tiles/dchm_terrainRGB_16/{z}/{x}/{y}.png'
	},
	metaData: {
		name: '富山県 数値樹冠高データ',
		sourceDataName: '富山県・DCHM（林野庁加工）',
		description:
			'富山県の数値樹冠高モデルをTerrain-RGB形式に加工したタイル。森林の樹冠高の分布を確認する際に利用できる。',
		attribution: '富山県_林野庁加工',
		location: '富山県',
		tags: ['森林', 'DCHM', '樹冠高'],
		minZoom: 8,
		maxZoom: 18,
		tileSize: 256,
		bounds: TOYAMA_BBOX,
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-toyama-maptiles',
		xyzImageTile: { x: 14438, y: 6402, z: 14 }
	},
	interaction: { clickable: true },
	style: {
		...DEFAULT_RASTER_DEM_STYLE,
		visualization: {
			...DEFAULT_RASTER_DEM_STYLE.visualization,
			demType: 'mapbox',
			uniformsData: {
				...DEFAULT_RASTER_DEM_STYLE.visualization.uniformsData,
				relief: { type: 'linear', min: 0, max: 45, colorMap: 'viridis' }
			}
		}
	}
};

export default entry;
