import type { CameraUpdateTransformFunction, LngLat, Point } from '$routes/map/utils/maplibre';

type CameraState = Parameters<CameraUpdateTransformFunction>[0];
export type GlobeZoomAnchor = { location: LngLat; point: Point; elevation?: number; };
type AnchorTerrain = {
	getElevationForLngLat: () => number;
	getElevationForLngLatZoom: () => number;
};
type AnchorTransform = CameraState & {
	isGlobeRendering: boolean;
	isPointOnMapSurface: (point: Point) => boolean;
	setLocationAtPoint: (location: LngLat, point: Point, elevation?: number) => void;
	locationToScreenPoint: (location: LngLat, terrain?: AnchorTerrain) => Point;
};

/**
 * MapLibre の transformCameraUpdate には、更新後の ITransform のコピーが渡る。
 * 公開型に含まれない投影メソッドへの依存をここに限定する。
 * 地形・投影の内部状態はコピーのまま使い、実際の地図には center/zoom だけを返す。
 */
export const correctGlobeZoomAnchor = (
	next: CameraState,
	anchor: GlobeZoomAnchor,
	previousCenter: LngLat = next.center
): ReturnType<CameraUpdateTransformFunction> => {
	const transform = next as Partial<AnchorTransform>;
	if (
		typeof transform.isPointOnMapSurface !== 'function'
		|| typeof transform.setLocationAtPoint !== 'function'
		|| typeof transform.locationToScreenPoint !== 'function'
	) return {};
	const latitudeScale = (latitude: number) => Math.max(1e-6, Math.cos(latitude * Math.PI / 180));
	const fallback = {
		center: previousCenter,
		zoom: next.zoom + (transform.isGlobeRendering
			? Math.log2(latitudeScale(previousCenter.lat) / latitudeScale(next.center.lat))
			: 0)
	};
	if (!transform.isPointOnMapSurface(anchor.point)) return fallback;
	// 入力開始時の標高を使い、DEMの読み込みやタイルの切り替えで基準面を変えない。
	const terrain = anchor.elevation === undefined ? undefined : {
		getElevationForLngLat: () => anchor.elevation!,
		getElevationForLngLatZoom: () => anchor.elevation!
	};
	transform.setLocationAtPoint(anchor.location, anchor.point, anchor.elevation);
	let projected = transform.locationToScreenPoint(anchor.location, terrain);
	// 球面の setLocationAtPoint は標高を無視するため、標高あり／なしの投影差を
	// 画面座標で戻す。Mercatorへの遷移後は上の標高付き位置合わせだけで解ける。
	for (let i = 0; terrain && transform.isGlobeRendering && i < 12; i++) {
		const dx = anchor.point.x - projected.x;
		const dy = anchor.point.y - projected.y;
		if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 0.001) break;
		const surfacePoint = transform.locationToScreenPoint(anchor.location);
		surfacePoint.x += dx;
		surfacePoint.y += dy;
		if (!transform.isPointOnMapSurface(surfacePoint)) return fallback;
		transform.setLocationAtPoint(anchor.location, surfacePoint);
		projected = transform.locationToScreenPoint(anchor.location, terrain);
	}
	// 地平線の外や極付近では解がないことがある。遠い解へカメラを飛ばさない。
	if (
		!Number.isFinite(next.zoom) || !Number.isFinite(next.center.lng)
		|| !Number.isFinite(next.center.lat)
		|| !Number.isFinite(projected.x) || !Number.isFinite(projected.y)
		|| Math.hypot(projected.x - anchor.point.x, projected.y - anchor.point.y) > 1
	) return fallback;
	// setLocationAtPoint が行う緯度によるズーム補正も一緒に反映する。
	return { center: next.center, zoom: next.zoom };
};
