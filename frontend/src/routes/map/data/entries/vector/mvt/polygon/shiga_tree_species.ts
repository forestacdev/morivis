import { MAP_IMAGE_BASE_PATH } from '$routes/constants';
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
import type { FieldDef } from '$routes/map/data/types/vector/properties';

const resourceFields: FieldDef[] = [
	{ key: '立木本数', type: 'number', unit: '本' },
	{ key: '立木密度', type: 'number', unit: '本/ha' },
	{ key: '平均樹高', type: 'number', unit: 'm' },
	{ key: '平均直径', type: 'number', unit: 'cm' },
	{ key: '合計材積', type: 'number', unit: 'm³' },
	{ key: 'ha材積', label: 'ha当たり材積', type: 'number', unit: 'm³/ha' },
	{ key: '収量比数', type: 'number' },
	{ key: '相対幹距比', type: 'number', unit: '%' },
	{ key: '形状比', type: 'number' },
	{ key: '樹冠長率', type: 'number', unit: '%' },
	{ key: '平均傾斜', type: 'number', unit: '度' },
	{ key: '最大傾斜', type: 'number', unit: '度' },
	{ key: '最小傾斜', type: 'number', unit: '度' },
	{ key: '最頻傾斜', type: 'number', unit: '度' }
];

const entry: PolygonEntry<TileMetaData> = {
	id: 'shiga_tree_species',
	type: 'vector',
	format: {
		type: 'mvt',
		geometryType: 'Polygon',
		url: 'https://rinya-geospatial.com/tiles/treespecies_25/{z}/{x}/{y}.pbf'
	},
	metaData: {
		name: '滋賀県 樹種ポリゴン',
		sourceDataName: '滋賀県・樹種ポリゴン（林野庁加工）',
		description:
			'滋賀県の航空レーザ測量成果に基づく森林資源解析結果を加工した樹種ポリゴン。樹種の分布や樹高・立木密度・材積などの確認に利用できる。',
		attribution: '滋賀県_林野庁加工',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/rinya-shiga-maptiles',
		location: '滋賀県',
		tags: ['森林', '林相図'],
		minZoom: 8,
		maxZoom: 16,
		sourceLayer: 'treespecies_25_2023',
		bounds: [135.76373248, 34.79057083, 136.45503834, 35.70373731],
		xyzImageTile: { x: 14397, y: 6479, z: 14 },
		mapImage: `${MAP_IMAGE_BASE_PATH}/shiga_tree_species.webp`
	},
	properties: {
		fields: [
			...TREE_SPECIES_FIELDS.map((field) =>
				field.key === '森林計測年'
					? {
						...field,
						format: { date: { inputPatterns: ['YYYY-MM-DD'], invalidText: '不明' } }
					}
					: field
			),
			...resourceFields
		],
		attributeView: {
			popupKeys: [...TREE_SPECIES_POPUP_KEYS, ...resourceFields.map((field) => field.key)],
			titles: [
				...TREE_SPECIES_TITLES,
				{ conditions: [], template: '滋賀県の樹種ポリゴン' }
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
		labels: {
			...TREE_SPECIES_LABELS,
			expressions: [
				...TREE_SPECIES_LABELS.expressions,
				...resourceFields.map((field) => ({
					key: field.key,
					name: field.label ?? field.key
				}))
			]
		},
		default: { ...DEFAULT_POLYGON_STYLE }
	}
};

export default entry;
