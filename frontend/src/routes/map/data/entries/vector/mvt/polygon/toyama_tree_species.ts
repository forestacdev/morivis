import { MAP_IMAGE_BASE_PATH } from '$routes/constants';
import { TOYAMA_BBOX } from '$routes/map/data/entries/_meta_data/_bounds';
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
	id: 'toyama_tree_species',
	type: 'vector',
	format: {
		type: 'mvt',
		geometryType: 'Polygon',
		url: 'https://rinya-toyama.geospatial.jp/tile/rinya/2024/tree_species/{z}/{x}/{y}.pbf'
	},
	metaData: {
		name: '富山県 樹種ポリゴン',
		sourceDataName: '富山県 樹種ポリゴン',
		description:
			'富山県の航空レーザ測量データから作成したレーザ林相図と簡易オルソ画像を判読し、樹種を区分したポリゴン。樹種の分布や面積、森林計測年の確認に利用できる。',
		attribution: '富山県森林政策課',
		downloadUrl: 'https://www.geospatial.jp/ckan/dataset/tree_species',
		location: '富山県',
		tags: ['森林', '林相図'],
		minZoom: 8,
		maxZoom: 18,
		sourceLayer: 'tree_species_toyamaken',
		bounds: TOYAMA_BBOX,
		xyzImageTile: { x: 14438, y: 6402, z: 14 },
		mapImage: `${MAP_IMAGE_BASE_PATH}/toyama_tree_species.webp`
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
				{ conditions: [], template: '富山県の樹種ポリゴン' }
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
