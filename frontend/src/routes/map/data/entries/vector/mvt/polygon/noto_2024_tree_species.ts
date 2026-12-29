import { MAP_IMAGE_BASE_PATH } from '$routes/constants';
import { NOTO_2024_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import {
	TREE_SPECIES_FIELDS,
	TREE_SPECIES_POPUP_KEYS,
	TREE_SPECIES_RELATIONS,
	TREE_SPECIES_TITLES
} from '$routes/map/data/entries/vector/_properties';
import {
	DEFAULT_POLYGON_STYLE,
	TREE_MATCH_COLOR_STYLE,
	TREE_SINGLE_COLOR_STYLE,
	TREE_SPECIES_LABELS,
	TREE_SPECIES_OUTLINE
} from '$routes/map/data/entries/vector/_style';
import type { PolygonEntry, TileMetaData } from '$routes/map/data/types/vector';

const entry: PolygonEntry<TileMetaData> = {
	id: 'noto_2024_tree_species',
	type: 'vector',
	format: {
		type: 'mvt',
		geometryType: 'Polygon',
		url: 'https://rinya-geospatial.com/tiles/treespecies_17/{z}/{x}/{y}.pbf'
	},
	metaData: {
		name: '能登地域（2024年） 樹種ポリゴン',
		sourceDataName: '林野庁・樹種ポリゴン（能登地域2024）',
		description:
			'令和6年能登半島地震の発災後の航空レーザ測量データから作成した、能登地域の樹種ポリゴン。樹種や土地被覆の分布、面積の確認に利用できる。',
		attribution: '林野庁',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-treespecies-noto2024',
		location: '石川県',
		tags: ['森林', '林相図', '地震'],
		minZoom: 8,
		maxZoom: 16,
		sourceLayer: '樹種ポリゴン',
		bounds: NOTO_2024_BBOX,
		xyzImageTile: { x: 14422, y: 6365, z: 14 },
		mapImage: `${MAP_IMAGE_BASE_PATH}/noto_2024_tree_species.webp`
	},
	properties: {
		fields: TREE_SPECIES_FIELDS.map((field) =>
			field.key === '森林計測年'
				? {
					...field,
					format: { date: { inputPatterns: ['YYYY-MM-DD'], invalidText: '不明' } }
				}
				: field
		),
		attributeView: {
			popupKeys: [...TREE_SPECIES_POPUP_KEYS],
			titles: [
				...TREE_SPECIES_TITLES,
				{ conditions: [], template: '能登地域の樹種ポリゴン' }
			],
			relations: { ...TREE_SPECIES_RELATIONS }
		}
	},
	interaction: { clickable: true },
	style: {
		type: 'fill',
		opacity: 0.5,
		colors: {
			key: '解析樹種',
			show: true,
			expressions: [
				{ ...TREE_SINGLE_COLOR_STYLE },
				{
					...TREE_MATCH_COLOR_STYLE,
					mapping: {
						...TREE_MATCH_COLOR_STYLE.mapping,
						// 配信データは半角N、共通定義は全角Ｎを使用している。
						categories: TREE_MATCH_COLOR_STYLE.mapping.categories.map((category) =>
							category === 'その他Ｎ' ? 'その他N' : String(category)
						)
					}
				}
			]
		},
		outline: { ...TREE_SPECIES_OUTLINE },
		labels: { ...TREE_SPECIES_LABELS },
		default: { ...DEFAULT_POLYGON_STYLE }
	}
};

export default entry;
