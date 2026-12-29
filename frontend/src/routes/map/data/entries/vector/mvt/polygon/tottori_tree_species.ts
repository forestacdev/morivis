import { MAP_IMAGE_BASE_PATH } from '$routes/constants';
import { TOTTORI_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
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

// 樹種・樹種IDは未収録。解析樹種IDは代表タイルで不整合を確認したため表示対象外。
const excludedFields = new Set(['樹種', '樹種ID', '解析樹種ID']);

const entry: PolygonEntry<TileMetaData> = {
	id: 'tottori_tree_species',
	type: 'vector',
	format: {
		type: 'mvt',
		geometryType: 'Polygon',
		url: 'https://rinya-tottori.geospatial.jp/tile/rinya/2024/tree_species_tottori/{z}/{x}/{y}.pbf'
	},
	metaData: {
		name: '鳥取県 樹種ポリゴン',
		sourceDataName: '鳥取県「樹種ポリゴン」',
		description:
			'鳥取県等が2018〜2024年度に実施した航空レーザ測量データから作成した樹種ポリゴン。樹種や土地被覆の分布、面積や森林計測年の確認に利用できる。',
		attribution: '鳥取県林政企画課',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/tree_species_tottori',
		location: '鳥取県',
		tags: ['森林', '林相図'],
		minZoom: 8,
		maxZoom: 18,
		sourceLayer: '樹種ポリゴン_鳥取県',
		bounds: TOTTORI_BBOX,
		xyzImageTile: { x: 14282, y: 6470, z: 14 },
		mapImage: `${MAP_IMAGE_BASE_PATH}/tottori_tree_species.webp`
	},
	properties: {
		fields: TREE_SPECIES_FIELDS.filter((field) => !excludedFields.has(field.key)).map((field) =>
			field.key === '森林計測年'
				? {
					...field,
					format: { date: { inputPatterns: ['YYYY/MM/DD'], invalidText: '不明' } }
				}
				: field
		),
		attributeView: {
			popupKeys: TREE_SPECIES_POPUP_KEYS.filter((key) => !excludedFields.has(key)),
			titles: [
				{ conditions: ['解析樹種'], template: '{解析樹種}' },
				{ conditions: [], template: '鳥取県の樹種ポリゴン' }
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
			expressions: TREE_SPECIES_LABELS.expressions.filter((expression) =>
				!excludedFields.has(expression.key)
			)
		},
		default: { ...DEFAULT_POLYGON_STYLE }
	}
};

export default entry;
