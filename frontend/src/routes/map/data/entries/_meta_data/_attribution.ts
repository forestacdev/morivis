export type Attribution = {
	name: string;
	url: string;
	sources?: readonly Attribution[];
};

// 基本的なAttributionデータ（部品）
const baseAttributions = {
	森林文化アカデミー: {
		name: '森林文化アカデミー',
		url: 'https://www.forest.ac.jp/'
	},
	Mapterhorn: {
		name: '© Mapterhorn',
		url: 'https://mapterhorn.com/attribution'
	},
	MIERUNE: {
		name: 'MIERUNE Inc.',
		url: 'https://mierune.co.jp/'
	},
	国土地理院: {
		name: '国土地理院',
		url: 'https://maps.gsi.go.jp/development/ichiran.html'
	},
	国土地理院最適化ベクトルタイル: {
		name: '国土地理院最適化ベクトルタイル',
		url: 'https://github.com/gsi-cyberjapan/optimal_bvmap'
	},
	NASA: {
		name: 'NASA/Goddard Space Flight Center/Reto Stöckli',
		url: 'https://earthdata.nasa.gov/'
	},
	岐阜県森林研究所: {
		name: '岐阜県森林研究所',
		url: 'https://www.forest.rd.pref.gifu.lg.jp/index.html'
	},
	エコリス地図タイル: {
		name: 'エコリス地図タイル',
		url: 'https://map.ecoris.info/#contents'
	},
	産総研地質調査総合センター: {
		name: '産総研地質調査総合センター',
		url: 'https://gbank.gsj.jp/seamless/index.html?lang=ja'
	},
	国土数値情報: {
		name: '国土数値情報',
		url: 'https://nlftp.mlit.go.jp/'
	},
	産総研シームレス標高タイル: {
		name: '産総研シームレス標高タイル',
		url: 'https://gbank.gsj.jp/seamless/elev/'
	},
	Q地図タイル: {
		name: 'Q地図タイル',
		url: 'https://info.qchizu.xyz/qchizu/reprint/'
	},
	OSM: {
		name: '© OpenStreetMap contributors',
		url: 'https://www.openstreetmap.org/copyright'
	},
	OpenTopoMap: {
		name: '© OpenTopoMap (CC BY-SA 3.0) / © OpenStreetMap contributors / SRTM / Sonny',
		url: 'https://opentopomap.org/about#verwendung'
	},
	OMT: {
		name: '© OpenMapTiles',
		url: 'https://openmaptiles.org/'
	},
	USGS: {
		name: '© U.S. Geological Survey',
		url: 'https://www.usgs.gov/'
	},
	Esri: {
		name:
			'© Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, © OpenStreetMap contributors, and the GIS User Community',
		url: ''
	},
	株式会社アドイン研究所: {
		name: '株式会社アドイン研究所',
		url: 'https://www.owl-sys.com/'
	},
	林野庁: {
		name: '林野庁',
		url: 'https://www.rinya.maff.go.jp/index.html'
	},
	東京都: {
		name: '東京都',
		url: 'https://portal.data.metro.tokyo.lg.jp/'
	},
	環境省生物多様性センター: {
		name: '環境省生物多様性センター',
		url: 'https://www.biodic.go.jp'
	},
	愛媛県森林資源データ: {
		name: '愛媛県森林資源データ',
		url: 'https://www.geospatial.jp/ckan/organization/ehime-ringyou'
	},
	栃木県森林資源データ: {
		name: '栃木県森林資源データ',
		url: 'https://www.geospatial.jp/ckan/organization/tochigipref-shinrin-seibi'
	},
	高知県森林資源データ: {
		name: '高知県森林資源データ',
		url: 'https://www.geospatial.jp/ckan/organization/kochipref-mori'
	},
	兵庫県: {
		name: '兵庫県',
		url: 'https://www.geospatial.jp/ckan/organization/hyogopref-rinmu-chisan'
	},
	三重県: {
		name: '三重県',
		url: 'https://www.pref.mie.lg.jp/'
	},
	山形県: {
		name: '山形県',
		url: 'https://www.pref.yamagata.jp/'
	},
	山梨県: {
		name: '山梨県',
		url: 'https://www.geospatial.jp/ckan/dataset/yamanashi-pointcloud-2024'
	},
	長野県: {
		name: '長野県',
		url: 'https://www.pref.nagano.lg.jp/'
	},
	大阪府: {
		name: '大阪府',
		url: 'https://www.pref.osaka.lg.jp/'
	},
	森林総合研究所: {
		name: '森林総合研究所',
		url: 'https://www.ffpri.go.jp/ffpri.html'
	},
	防災科学技術研究所: {
		name: '防災科学技術研究所',
		url: 'https://www.bosai.go.jp/'
	},
	ハザードマップポータルサイト: {
		name: 'ハザードマップポータルサイト',
		url: 'https://disaportal.gsi.go.jp/hazardmapportal/hazardmap/copyright/opendata.html'
	},
	P2P地震情報: {
		name: 'P2P地震情報',
		url: 'https://www.p2pquake.net/develop/json_api_v2/'
	},
	長野県林業総合センター: {
		name: '長野県林業総合センター',
		url: 'https://www.pref.nagano.lg.jp/ringyosogo/'
	},
	広島県林業課: {
		name: '広島県林業課',
		url: 'https://www.pref.hiroshima.lg.jp/'
	},
	神奈川県森林再生課: {
		name: '神奈川県森林再生課',
		url: 'https://www.pref.kanagawa.jp/'
	},
	PLATEAU: {
		name: '国土交通省 Project PLATEAU',
		url: 'https://www.mlit.go.jp/plateau/'
	},
	'e-Stat': {
		name: 'e-Stat（政府統計の総合窓口）',
		url: 'https://www.e-stat.go.jp/'
	},
	DoboX: {
		name: 'DoboX',
		url: 'https://hiroshima-dobox.jp/index2'
	},
	登記所備付地図データ: {
		name: '登記所備付地図データ（法務省）',
		url: 'https://front.geospatial.jp/moj-chizu-xml-readme/'
	}
} as const;

// 二次加工データを含む完全なAttributionデータ
const attributionData = {
	...baseAttributions,

	// 二次加工データ
	京都府_林野庁加工: {
		name: '京都府（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/dataset/rinya-kyoto-maptiles'
	},
	宮城県_林野庁加工: {
		name: '宮城県（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/dataset/rinya-miyagi-maptiles'
	},
	東京都_林野庁加工: {
		name: '東京都（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/dataset/rinya-tokyo-maptiles'
	},
	富山県_林野庁加工: {
		name: '富山県（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/dataset/rinya-toyama-maptiles'
	},
	滋賀県_林野庁加工: {
		name: '滋賀県（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/dataset/rinya-shiga-maptiles'
	},
	長崎県_林野庁加工: {
		name: '長崎県（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/dataset/rinya-nagasaki-maptiles'
	},
	大阪府_林野庁加工: {
		name: '大阪府（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/organization/rinya',
		sources: [baseAttributions.大阪府, baseAttributions.林野庁]
	},
	広島県林業課_林野庁加工: {
		name: '広島県林業課（林野庁加工）',
		url: 'https://www.rinya.maff.go.jp/index.html',
		sources: [baseAttributions.広島県林業課, baseAttributions.林野庁]
	},
	神奈川県森林再生課_林野庁加工: {
		name: '神奈川県森林再生課（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/organization/rinya',
		sources: [baseAttributions.神奈川県森林再生課, baseAttributions.林野庁]
	},
	愛媛県林業政策課_林野庁加工: {
		name: '愛媛県林業政策課（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/organization/rinya',
		sources: [baseAttributions.愛媛県森林資源データ, baseAttributions.林野庁]
	},
	三重県_林野庁加工: {
		name: '三重県（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/organization/rinya',
		sources: [baseAttributions.三重県, baseAttributions.林野庁]
	},
	山形県_林野庁加工: {
		name: '山形県（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/organization/rinya',
		sources: [baseAttributions.山形県, baseAttributions.林野庁]
	},
	山梨県_林野庁加工: {
		name: '山梨県（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/dataset/rinya-yamanashi-maptiles',
		sources: [baseAttributions.山梨県, baseAttributions.林野庁]
	},
	長野県_林野庁加工: {
		name: '長野県（林野庁加工）',
		url: 'https://www.geospatial.jp/ckan/organization/rinya',
		sources: [baseAttributions.長野県, baseAttributions.林野庁]
	},
	森林総研・森林土壌デジタルマップ: {
		name: '森林総研・森林土壌デジタルマップ',
		url: 'https://www2.ffpri.go.jp/soilmap/index.html',
		sources: [baseAttributions.森林総合研究所]
	}
} as const;

export type AttributionData = typeof attributionData;

export type AttributionKey = keyof typeof attributionData | 'カスタムデータ' | (string & {});

// Map を作成
export const attributionMap: Map<string, Attribution> = new Map(
	Object.entries(attributionData).map(([key, value]) => [key, value])
);

export const getAttribution = (key: AttributionKey): Attribution | undefined => {
	if (attributionMap.has(key)) return attributionMap.get(key);
	// カスタムデータ or 任意の文字列
	return { name: key, url: '' };
};

export const getAttributionName = (key: AttributionKey): string | undefined => {
	if (attributionMap.has(key)) return attributionMap.get(key)?.name;
	return key;
};

export const getAttributionUrl = (key: AttributionKey): string | undefined => {
	if (attributionMap.has(key)) return attributionMap.get(key)?.url;
	return '';
};
