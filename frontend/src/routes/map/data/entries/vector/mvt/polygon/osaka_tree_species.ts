import { MAP_IMAGE_BASE_PATH } from '$routes/constants';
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

const entry: PolygonEntry<TileMetaData> = {
	id: 'osaka_tree_species',
	type: 'vector',
	format: {
		type: 'mvt',
		geometryType: 'Polygon',
		url: 'https://rinya-geospatial.com/tiles/treespecies_27/{z}/{x}/{y}.pbf'
	},
	metaData: {
		name: '大阪府 樹種ポリゴン',
		sourceDataName: '大阪府・樹種ポリゴン（林野庁加工）',
		description:
			'大阪府の航空レーザ測量成果に基づく森林資源解析結果を加工した樹種ポリゴン。樹種の分布や面積、森林計測年の確認に利用できる。',
		attribution: '大阪府_林野庁加工',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-osaka',
		location: '大阪府',
		tags: ['森林', '林相図'],
		minZoom: 8,
		maxZoom: 16,
		sourceLayer: '樹種ポリゴン_大阪府',
		bounds: [135.09129805, 34.27182083, 135.74660306, 35.05129278],
		xyzImageTile: { x: 14365, y: 6520, z: 14 },
		mapImage: `${MAP_IMAGE_BASE_PATH}/osaka_tree_species.webp`
	},
	properties: {
		fields: TREE_SPECIES_FIELDS.filter((field) => field.key !== '樹種ID').map((field) => {
			if (field.key === '森林計測年') {
				return {
					...field,
					format: { date: { inputPatterns: ['YYYY-MM-DD'], invalidText: '不明' } }
				};
			}
			return field.key === '樹種' ? { ...field, label: '原資料の樹種コード' } : field;
		}),
		attributeView: {
			popupKeys: TREE_SPECIES_POPUP_KEYS.filter((key) => key !== '樹種ID'),
			titles: [
				{ conditions: ['解析樹種'], template: '{解析樹種}' },
				{ conditions: [], template: '大阪府の樹種ポリゴン' }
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
			expressions: TREE_SPECIES_LABELS.expressions.filter(
				(expression) => expression.key !== '樹種ID' && expression.key !== '樹種'
			)
		},
		default: { ...DEFAULT_POLYGON_STYLE }
	}
};

export default entry;
