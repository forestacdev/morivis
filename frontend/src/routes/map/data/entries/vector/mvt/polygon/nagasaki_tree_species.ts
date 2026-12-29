import { MAP_IMAGE_BASE_PATH } from '$routes/constants';
import { NAGASAKI_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
import {
	TREE_SPECIES_FIELDS,
	TREE_SPECIES_POPUP_KEYS
} from '$routes/map/data/entries/vector/_properties';
import {
	DEFAULT_POLYGON_STYLE,
	TREE_MATCH_COLOR_STYLE,
	TREE_SINGLE_COLOR_STYLE,
	TREE_SPECIES_LABELS,
	TREE_SPECIES_OUTLINE
} from '$routes/map/data/entries/vector/_style';
import type { PolygonEntry, TileMetaData } from '$routes/map/data/types/vector';

// 樹種・樹種IDは未収録。県codeは代表タイルで不整合を確認したため表示対象外。
const excludedFields = new Set(['樹種', '樹種ID', '県code']);

const entry: PolygonEntry<TileMetaData> = {
	id: 'nagasaki_tree_species',
	type: 'vector',
	format: {
		type: 'mvt',
		geometryType: 'Polygon',
		url: 'https://rinya-geospatial.com/tiles/treespecies_42/{z}/{x}/{y}.pbf'
	},
	metaData: {
		name: '長崎県 樹種ポリゴン',
		sourceDataName: '長崎県・樹種ポリゴン（林野庁加工）',
		description:
			'長崎県の航空レーザ測量成果に基づく森林資源解析結果を加工した樹種ポリゴン。樹種や林相の分布、面積や森林計測年の確認に利用できる。',
		attribution: '長崎県_林野庁加工',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-nagasaki-maptiles',
		location: '長崎県',
		tags: ['森林', '林相図'],
		minZoom: 8,
		maxZoom: 16,
		sourceLayer: '樹種ポリゴン_長崎県',
		bounds: NAGASAKI_BBOX,
		xyzImageTile: { x: 28182, y: 13162, z: 15 },
		mapImage: `${MAP_IMAGE_BASE_PATH}/nagasaki_tree_species.webp`
	},
	properties: {
		fields: [
			{ key: '林相名', type: 'string' },
			...TREE_SPECIES_FIELDS.filter((field) => !excludedFields.has(field.key)).map((field) =>
				field.key === '森林計測年'
					? {
						...field,
						format: { date: { inputPatterns: ['YYYY-MM-DD'], invalidText: '不明' } }
					}
					: field
			)
		],
		attributeView: {
			popupKeys: [
				'林相名',
				...TREE_SPECIES_POPUP_KEYS.filter((key) => !excludedFields.has(key))
			],
			titles: [
				{ conditions: ['解析樹種'], template: '{解析樹種}' },
				{ conditions: [], template: '長崎県の樹種ポリゴン' }
			],
			relations: { cityCodeKey: '市町村code' }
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
		labels: {
			...TREE_SPECIES_LABELS,
			key: '解析樹種',
			expressions: [
				{ key: '林相名', name: '林相名' },
				...TREE_SPECIES_LABELS.expressions.filter((expression) =>
					!excludedFields.has(expression.key)
				)
			]
		},
		default: { ...DEFAULT_POLYGON_STYLE }
	}
};

export default entry;
