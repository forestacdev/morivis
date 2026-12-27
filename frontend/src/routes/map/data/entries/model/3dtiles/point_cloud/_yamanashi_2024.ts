import type { PointCloudStyle, Tiles3DEntry } from '$routes/map/data/types/model';
import { findCenterTile } from '$routes/map/utils/map/tile';

interface YamanashiPointCloudConfig {
	id: string;
	path: string;
	area: string;
	survey: '航空レーザー' | 'MMS';
	bounds: [number, number, number, number];
}

export const createYamanashiPointCloudEntry = (
	{ id, path, area, survey, bounds }: YamanashiPointCloudConfig
): Tiles3DEntry<PointCloudStyle> => ({
	id,
	type: 'model',
	format: {
		type: '3d-tiles',
		url: `https://yamanashi-tile.geospatial.jp/tile/2024/${path}/tileset.json`
	},
	metaData: {
		name: `山梨県 ${area} 点群（${survey}・2024年版）`,
		sourceDataName: '山梨県点群データ（航空LP・MMS）',
		description: survey === 'MMS'
			? `山梨県の道路沿いを収録したMMS点群の3D Tiles（業務区分${area}）。道路や沿道の地物の立体形状の確認に利用できる。`
			: `山梨県の${area}地域を収録した航空レーザー点群の3D Tiles。地形や建物・樹木の立体形状の確認に利用できる。`,
		attribution: '山梨県',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/yamanashi-pointcloud-2024',
		location: '山梨県',
		minZoom: 10,
		maxZoom: 22,
		tags: ['点群'],
		xyzImageTile: findCenterTile(bounds),
		// 各tilesetのroot.boundingVolume.boxをroot.transformで変換した8頂点の経緯度範囲。
		bounds
	},
	interaction: { clickable: false },
	style: {
		type: 'point-cloud',
		opacity: 0.7,
		pointSize: 1
	}
});
