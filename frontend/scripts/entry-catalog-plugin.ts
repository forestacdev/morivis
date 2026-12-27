import { readdir } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import path from 'node:path';
import { createServer, normalizePath, type Plugin, type ResolvedConfig } from 'vite';
import type { MorivisLayerEntry } from '../src/routes/map/data/types';

const moduleId = 'virtual:entry-catalog';
const resolvedId = '\0' + moduleId;
const entriesPath = 'src/routes/map/data/entries';

export const isCatalogEntryFile = (file: string): boolean =>
	file.endsWith('.ts') && !file.split('/').some((part) => part.startsWith('_'))
	&& !/(^lazy\/|(^|\/)index\.ts$|\.(spec|test)\.ts$)/.test(file);

/** 一覧の fallback は有効な entry のまま保ち、属性・補助レイヤー・個別の色分けを外す。 */
export const createCatalogFallback = (
	entry: MorivisLayerEntry,
	vectorStyles: Record<string, MorivisLayerEntry['style']>
): MorivisLayerEntry => {
	const fallback = {
		...entry,
		metaData: { ...entry.metaData, needsLazyHydration: true },
		style: { ...entry.style, visible: true }
	} as MorivisLayerEntry;
	if ('auxiliaryLayers' in fallback) delete fallback.auxiliaryLayers;
	if (fallback.type === 'model') delete fallback.properties;
	if (fallback.type === 'raster' && fallback.style.type === 'categorical') {
		fallback.style = {
			...fallback.style,
			legend: { type: 'category', name: '', colors: [], labels: [] }
		};
	}
	if (fallback.type === 'vector') {
		const style = vectorStyles[entry.style.type];
		if (!style) throw new Error(`Unsupported catalog vector style: ${entry.style.type}`);
		fallback.style = {
			...style,
			opacity: entry.style.opacity,
			visible: true,
			minZoom: fallback.style.minZoom,
			maxZoom: fallback.style.maxZoom
		} as typeof fallback.style;
		fallback.properties = { fields: [], attributeView: { popupKeys: [], titles: [] } };
	}
	return fallback;
};

export const createCatalogModule = (
	items: { file: string; entry: MorivisLayerEntry; }[]
): string => {
	// 共通の fallback スタイルを配信コード内で重複させない。各 entry の編集状態は分離する。
	const styles: string[] = [];
	const rows = items.map(({ file, entry }) => {
		const { style, ...rest } = entry;
		const serializedStyle = JSON.stringify(style);
		let index = styles.indexOf(serializedStyle);
		if (index < 0) index = styles.push(serializedStyle) - 1;
		return `{entry:{...${JSON.stringify(rest)},style:structuredClone(styles[${index}])},`
			+ `loadEntry:()=>import(${JSON.stringify(file)}).then(module=>module.default)}`;
	});
	return `const styles=[${styles.join(',')}];\nexport default [${rows.join(',\n')}];`;
};

/** 既存の宣言的な entry を開発・ビルド時だけ評価し、一覧と詳細の import を分離する。 */
export const entryCatalogPlugin = (publicEnv: Record<string, string>): Plugin => {
	let config: ResolvedConfig;
	let pending: Promise<string> | undefined;
	const dependencies = new Set<string>();
	const generate = async () => {
		// 評価用 Vite は待受ポートを開かず、アプリのプラグインも再実行しない。
		const httpServer = createHttpServer();
		const evaluator = await createServer({
			configFile: false,
			envFile: false,
			root: config.root,
			mode: config.mode,
			publicDir: false,
			appType: 'custom',
			resolve: {
				alias: {
					$routes: path.join(config.root, 'src/routes'),
					$lib: path.join(config.root, 'src/lib')
				}
			},
			plugins: [{
				name: 'catalog-public-env',
				resolveId: (id) => id === '$env/static/public' ? '\0catalog-public-env' : null,
				load: (id) =>
					id === '\0catalog-public-env'
						? Object.entries(publicEnv).filter(([key]) => key.startsWith('PUBLIC_'))
							.map(([key, value]) => `export const ${key}=${JSON.stringify(value)};`)
							.join('\n')
						: null
			}],
			server: { middlewareMode: true, watch: null, hmr: { server: httpServer } },
			optimizeDeps: { noDiscovery: true, include: [] }
		});
		try {
			const root = path.join(config.root, entriesPath);
			const files = (await readdir(root, { recursive: true })).map(normalizePath)
				.filter(isCatalogEntryFile).sort();
			const defaults = await evaluator.ssrLoadModule(`/${entriesPath}/vector/_style.ts`);
			const vectorStyles = {
				circle: defaults.DEFAULT_VECTOR_POINT_STYLE,
				line: defaults.DEFAULT_VECTOR_LINE_STYLE,
				fill: defaults.DEFAULT_VECTOR_POLYGON_STYLE
			};
			const items = await Promise.all(files.map(async (file) => {
				const modulePath = `/${entriesPath}/${file}`;
				const module = await evaluator.ssrLoadModule(modulePath);
				return {
					file: modulePath,
					entry: createCatalogFallback(module.default, vectorStyles)
				};
			}));
			dependencies.clear();
			dependencies.add(root);
			for (const file of evaluator.moduleGraph.fileToModulesMap.keys()) {
				dependencies.add(file);
			}
			return createCatalogModule(items);
		} finally {
			await evaluator.close();
		}
	};
	return {
		name: 'entry-catalog',
		configResolved: (resolved) => {
			config = resolved;
		},
		resolveId: (id) => id === moduleId ? resolvedId : null,
		load: async (id) => {
			if (id !== resolvedId) return;
			pending ??= generate().catch((error) => {
				pending = undefined;
				throw error;
			});
			const code = await pending;
			return code;
		},
		watchChange: () => {
			pending = undefined;
		},
		configureServer: (server) => {
			server.watcher.add(path.join(config.root, entriesPath));
			server.watcher.on('all', (_event, file) => {
				if (
					!dependencies.has(file) && !file.startsWith(path.join(config.root, entriesPath))
				) return;
				pending = undefined;
				const module = server.moduleGraph.getModuleById(resolvedId);
				if (!module) return;
				server.moduleGraph.invalidateModule(module);
				server.ws.send({ type: 'full-reload' });
			});
		}
	};
};
