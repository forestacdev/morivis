export type PlaceholderKind = 'point-cloud' | 'model' | 'raster' | 'vector' | 'tiles' | 'data';

const themes: Record<PlaceholderKind, { label: string; accent: string; background: string; }> = {
	'point-cloud': { label: 'POINT CLOUD', accent: '#a8d5be', background: '#263b33' },
	model: { label: '3D MODEL', accent: '#c2bedf', background: '#333143' },
	raster: { label: 'RASTER', accent: '#d9c49a', background: '#3c362c' },
	vector: { label: 'VECTOR', accent: '#a8cbe1', background: '#293943' },
	tiles: { label: 'MAP TILES', accent: '#a9d2c9', background: '#2a3b39' },
	data: { label: 'GEODATA', accent: '#bccbd1', background: '#303a3f' }
};

const cachedImages = new Map<PlaceholderKind, string>();

/** 実データのプレビューと区別できる、形式ごとの抽象イラスト。 */
const createPointCloud = (): string => {
	const surface: { depth: number; svg: string; }[] = [];
	const sides: string[] = [];
	for (let column = 0; column <= 12; column++) {
		for (let row = 0; row <= 12; row++) {
			const x = column - 6;
			const y = row - 6;
			const height = 12
				+ 38 * Math.exp(-((x + 1.3) ** 2 / 10 + (y + 0.7) ** 2 / 14))
				+ 16 * Math.exp(-((x - 3) ** 2 / 8 + (y - 2) ** 2 / 8));
			const screenX = 128 + (x - y) * 7.1;
			const groundY = 136 + (x + y) * 3.7;
			const radius = 1.7 + (column + row) / 48;
			surface.push({
				depth: column + row,
				svg: `<circle cx="${screenX.toFixed(1)}" cy="${(groundY - height).toFixed(1)}" r="${
					radius.toFixed(1)
				}" opacity="${(0.55 + height / 120).toFixed(2)}"/>`
			});
			// 手前の断面にも点を置き、地表面の高さと奥行きを示す。
			if (column === 12 || row === 12) {
				for (let level = 0; level < height - 3; level += 6) {
					sides.push(
						`<circle cx="${screenX.toFixed(1)}" cy="${
							(groundY - level).toFixed(1)
						}" r="1.3" opacity=".3"/>`
					);
				}
			}
		}
	}
	return `
		<path d="M128 91.6 213.2 136 128 180.4 42.8 136Z" fill="currentColor" fill-opacity=".04" stroke="currentColor" stroke-opacity=".18"/>
		<g fill="currentColor">${sides.join('')}${
		surface.sort((a, b) => a.depth - b.depth).map(point => point.svg).join('')
	}</g>`;
};

const createIllustration = (kind: PlaceholderKind): string => {
	switch (kind) {
		case 'point-cloud':
			return createPointCloud();
		case 'model':
			return `
				<path d="M128 58 180 88 128 118 76 88Z" fill="currentColor" fill-opacity=".22"/>
				<g fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">
					<path d="M128 58 180 88V148L128 178 76 148V88Z M76 88 128 118 180 88 M128 118V178"/>
				</g>`;
		case 'vector':
			return `
				<path d="M78 142 94 72 169 86 180 148 119 167Z" fill="currentColor" fill-opacity=".15"/>
				<path d="M78 142 94 72 169 86 180 148 119 167Z M94 72 119 167 169 86" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
				<g fill="currentColor">
					<circle cx="78" cy="142" r="5"/><circle cx="94" cy="72" r="5"/><circle cx="169" cy="86" r="5"/>
					<circle cx="180" cy="148" r="5"/><circle cx="119" cy="167" r="5"/>
				</g>`;
		case 'raster':
			return `
				<g fill="currentColor">
					<path d="M72 64H104V96H72Z M112 104H144V136H112Z M152 144H184V176H152Z"/>
					<path d="M112 64H144V96H112Z M152 104H184V136H152Z M72 144H104V176H72Z" opacity=".55"/>
					<path d="M152 64H184V96H152Z M72 104H104V136H72Z M112 144H144V176H112Z" opacity=".25"/>
				</g>`;
		case 'tiles':
			return `
				<g fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round">
					<path d="M90 156V176H184V82H164 M78 144V164H172V70H152"/>
					<rect x="66" y="58" width="94" height="94" rx="4" fill="currentColor" fill-opacity=".12"/>
					<path d="M66 105H160 M113 58V152"/>
				</g>`;
		case 'data':
			return `
				<g fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
					<path d="M86 60H143L170 87V174H86Z M143 60V87H170"/>
					<path d="M104 110H152 M104 129H152 M104 148H134"/>
				</g>`;
	}
};

export const generatePlaceholderImage = (kind: PlaceholderKind): string => {
	const cached = cachedImages.get(kind);
	if (cached) return cached;

	const { label, accent, background } = themes[kind];
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
		<path fill="${background}" d="M0 0H256V256H0Z"/>
		<g color="${accent}">${createIllustration(kind)}</g>
		<text x="128" y="215" text-anchor="middle" fill="${accent}" font-family="system-ui,sans-serif" font-size="13" font-weight="600" letter-spacing="1.2">${label}</text>
	</svg>`;
	const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
	cachedImages.set(kind, url);
	return url;
};
