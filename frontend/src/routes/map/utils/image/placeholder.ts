export type PlaceholderKind = 'point-cloud' | 'model' | 'raster' | 'vector' | 'tiles' | 'data';

const themes: Record<PlaceholderKind, { label: string; accent: string; glow: string; }> = {
	'point-cloud': { label: 'POINT CLOUD', accent: '#9ce5c1', glow: '#367968' },
	model: { label: '3D MODEL', accent: '#c4c1f3', glow: '#57517e' },
	raster: { label: 'RASTER', accent: '#e6ce99', glow: '#736247' },
	vector: { label: 'VECTOR', accent: '#9dcfef', glow: '#406880' },
	tiles: { label: 'MAP TILES', accent: '#a8d9cc', glow: '#3e7169' },
	data: { label: 'GEODATA', accent: '#bbcbd0', glow: '#506a73' }
};

const cachedImages = new Map<PlaceholderKind, string>();

/** 実データのプレビューと区別できる、形式ごとの抽象イラスト。 */
const createPointCloud = (): string => {
	const points: string[] = [];
	for (let row = 0; row < 18; row++) {
		for (let column = 0; column < 22; column++) {
			const u = column / 21;
			const v = row / 17;
			const height = 41 * Math.exp(-((u - 0.62) ** 2 + (v - 0.44) ** 2) * 13)
				+ 18 * Math.exp(-((u - 0.21) ** 2 + (v - 0.7) ** 2) * 24);
			const x = 128 + (u - v) * 90;
			const y = 89 + (u + v) * 39 - height;
			const opacity = 0.28 + v * 0.35 + height / 110;
			points.push(
				`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${
					(1 + v * 0.65).toFixed(2)
				}" opacity="${opacity.toFixed(2)}"/>`
			);
		}
	}
	return `<g fill="currentColor">${points.join('')}</g>`;
};

const createIllustration = (kind: PlaceholderKind): string => {
	switch (kind) {
		case 'point-cloud':
			return createPointCloud();
		case 'model':
			return `
				<path d="M128 58 190 91 128 127 66 91Z" fill="currentColor" fill-opacity=".16"/>
				<path d="M66 91 128 127 128 177 66 141Z" fill="currentColor" fill-opacity=".05"/>
				<path d="M128 127 190 91 190 141 128 177Z" fill="currentColor" fill-opacity=".1"/>
				<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
					<path d="M128 58 190 91 190 141 128 177 66 141 66 91Z M66 91 128 127 190 91 M128 127V177"/>
					<path d="M128 58V108L66 141 M128 108 190 141" opacity=".25" stroke-dasharray="3 5"/>
					<path d="M97 75 159 109 M159 75 97 109 M97 109V159 M159 109V159" opacity=".35"/>
				</g>
				<g fill="currentColor"><circle cx="128" cy="58" r="3"/><circle cx="128" cy="127" r="3"/><circle cx="190" cy="141" r="3"/></g>`;
		case 'vector':
			return `
				<path d="M61 132 91 72 160 64 199 118 146 172 79 164Z" fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-opacity=".3"/>
				<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
					<path d="M61 132 116 111 91 72 M116 111 160 64 M116 111 146 172 M116 111 199 118" opacity=".65"/>
					<path d="M79 164 116 111 160 64" stroke-width="3"/>
				</g>
				<g fill="#152925" stroke="currentColor" stroke-width="2">
					<circle cx="79" cy="164" r="4"/><circle cx="116" cy="111" r="5"/><circle cx="160" cy="64" r="4"/>
					<circle cx="61" cy="132" r="3"/><circle cx="91" cy="72" r="3"/><circle cx="199" cy="118" r="3"/><circle cx="146" cy="172" r="3"/>
				</g>`;
		default:
			return `
				<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
					<path d="M59 137 128 176 197 137" opacity=".25"/>
					<path d="M59 120 128 159 197 120" opacity=".5"/>
					<path d="M128 62 197 101 128 140 59 101Z" fill="currentColor" fill-opacity=".09"/>
					<path d="M82 88 151 127 M105 75 174 114 M82 114 151 75 M105 127 174 88" opacity=".4"/>
				</g>
				<path d="M128 88 151 101 128 114 105 101Z" fill="currentColor" fill-opacity=".65"/>
				<path d="M151 101 174 114 151 127 128 114Z" fill="currentColor" fill-opacity=".25"/>`;
	}
};

export const generatePlaceholderImage = (kind: PlaceholderKind): string => {
	const cached = cachedImages.get(kind);
	if (cached) return cached;

	const { label, accent, glow } = themes[kind];
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
		<defs>
			<linearGradient id="background" x2="1" y2="1">
				<stop stop-color="#1c302d"/><stop offset="1" stop-color="#101c20"/>
			</linearGradient>
			<radialGradient id="glow"><stop stop-color="${glow}" stop-opacity=".5"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
			<pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r=".65" fill="${accent}" opacity=".12"/></pattern>
		</defs>
		<path fill="url(#background)" d="M0 0H256V256H0Z"/>
		<ellipse cx="135" cy="112" rx="130" ry="115" fill="url(#glow)"/>
		<path fill="url(#grid)" d="M0 0H256V256H0Z"/>
		<path d="M20 42V20H42 M214 236H236V214" stroke="${accent}" stroke-opacity=".25" fill="none"/>
		<g color="${accent}">${createIllustration(kind)}</g>
		<path d="M28 207H44" stroke="${accent}" stroke-width="2"/>
		<text x="28" y="230" fill="#edf4f1" font-family="system-ui,sans-serif" font-size="13" font-weight="600" letter-spacing="1.8">${label}</text>
	</svg>`;
	const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
	cachedImages.set(kind, url);
	return url;
};
