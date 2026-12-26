import { expect, test } from '@playwright/test';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

let script = '';
let stylesheet = '';

test.beforeAll(async () => {
	const dependencies = fileURLToPath(
		new URL('./__fixtures__/data-menu-thumbnail-dependencies.ts', import.meta.url)
	);
	const result = await build({
		configFile: false,
		logLevel: 'error',
		plugins: [
			{
				name: 'thumbnail-test-dependencies',
				enforce: 'pre',
				resolveId: (source, importer) => {
					if (
						importer?.endsWith('/utils/image/index.ts')
						&& ['./raster', './vector'].includes(source)
					) return dependencies;
					return undefined;
				}
			},
			svelte({ configFile: false })
		],
		resolve: {
			conditions: ['browser'],
			alias: [
				...[
					'stores/layers',
					'stores/ui',
					'stores/notification',
					'stores/map',
					'stores/confirmation',
					'map/utils/image/vector',
					'map/utils/platform/request',
					'map/utils/platform/viewport'
				].map(path => ({ find: `$routes/${path}`, replacement: dependencies })),
				{ find: /^\$routes\/map\/data\/entries$/, replacement: dependencies },
				{
					find: '$lib',
					replacement: fileURLToPath(new URL('../src/lib', import.meta.url))
				},
				{
					find: '$routes',
					replacement: fileURLToPath(new URL('../src/routes', import.meta.url))
				}
			]
		},
		build: {
			write: false,
			minify: false,
			lib: {
				entry: fileURLToPath(
					new URL('./__fixtures__/data-menu-thumbnail.ts', import.meta.url)
				),
				formats: ['iife'],
				name: 'DataMenuThumbnailTest'
			}
		}
	});
	const bundle = Array.isArray(result) ? result[0] : result;
	if (!('output' in bundle)) throw new Error('Unexpected build output');
	for (const output of bundle.output) {
		if (output.type === 'chunk') script += output.code;
		else if (output.fileName.endsWith('.css')) stylesheet += String(output.source);
	}
});

test.beforeEach(async ({ page }, testInfo) => {
	await page.route(
		'https://thumbnail.example.invalid/**',
		route => route.fulfill({ status: 404 })
	);
	await page.setContent(
		`<html><body data-harness="${
			testInfo.title.startsWith('おすすめ:') ? 'recommended' : 'catalog'
		}"></body></html>`
	);
	await page.addStyleTag({
		content: stylesheet + `
			[data-testid="card"] > div { width: 256px; height: 342px; }
			[data-testid="recommended"] .flex { display: flex; }
			[data-testid="recommended"] .flex-col { flex-direction: column; }
			[data-testid="recommended"] .overflow-hidden { overflow: hidden; }
			[data-testid="recommended"] button[draggable] { flex: 0 0 240px; height: 140px; position: relative; }
			[data-testid="recommended"] img { width: 128px; height: 128px; }
		`
	});
	await page.addScriptTag({ content: script });
});

for (const kind of ['broken', 'cover', 'rejected', 'empty']) {
	test(`${kind}: 失敗を表示し、マウス・キーボードの選択と追加を無効にする`, async ({ page }) => {
		await page.getByRole('button', { name: `show-${kind}`, exact: true }).click();
		const card = page.getByTestId('card');
		const button = card.locator('button.card-front');
		await expect(card.getByRole('status')).toHaveText('配信元からデータを取得できません');
		await expect(button).toBeDisabled();
		await button.click({ force: true });
		await button.evaluate(element => element.focus());
		await page.keyboard.press('Enter');
		await page.keyboard.press('Space');
		await card.hover();
		await expect(card.getByRole('button', { name: 'データを追加' })).toHaveCount(0);
		await expect(page.getByTestId('selected')).toHaveText('none');
		await expect(page.getByTestId('added')).toHaveText('none');

		await page.getByRole('button', { name: 'show-healthy', exact: true }).click();
		await expect(button).toBeEnabled();
		await expect(card.getByRole('status')).toHaveCount(0);
		await button.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByTestId('selected')).toHaveText('healthy');
	});
}

test('読み込み中は操作を止め、切り替え前の遅い失敗を次のカードに反映しない', async ({ page }) => {
	await page.getByRole('button', { name: 'show-pending', exact: true }).click();
	const card = page.getByTestId('card');
	const button = card.locator('button.card-front');
	await expect(button).toBeDisabled();
	await expect(button).toHaveAttribute('aria-busy', 'true');
	await expect(card.getByRole('status')).toHaveCount(0);
	await page.getByRole('button', { name: 'show-healthy-cover', exact: true }).click();
	await expect(button).toBeEnabled();
	await page.getByRole('button', { name: 'finish-pending', exact: true }).click();
	await expect(button).toBeEnabled();
	await expect(card.getByRole('status')).toHaveCount(0);
	await card.hover();
	await card.getByRole('button', { name: 'データを追加' }).click();
	await expect(page.getByTestId('added')).toHaveText('healthy-cover');
});

test('形式固有のプレースホルダーを取得失敗として扱わない', async ({ page }) => {
	await page.getByRole('button', { name: 'show-mbtiles', exact: true }).click();
	const card = page.getByTestId('card');
	await expect(card.locator('button.card-front')).toBeEnabled();
	await expect(card.getByRole('status')).toHaveCount(0);
	await card.locator('button.card-front').click();
	await expect(page.getByTestId('selected')).toHaveText('mbtiles');
});

test('おすすめ: 失敗したカードを外して次の候補を補充し、残りを選択できる', async ({ page }) => {
	await page.getByRole('button', { name: 'mixed', exact: true }).click();
	const recommendations = page.getByTestId('recommended');
	await expect(recommendations.getByRole('button', { name: /broken|cover|rejected|empty/ }))
		.toHaveCount(0);
	await expect(recommendations.locator('button[draggable]')).toHaveCount(15);
	await expect(recommendations.getByRole('button', { name: '18-healthy-14', exact: true }))
		.toHaveCount(1);
	const first = recommendations.getByRole('button', { name: '04-healthy-0', exact: true });
	await expect(first).toBeEnabled();
	await expect(first).toHaveAttribute('draggable', 'true');
	await first.click();
	await expect(page.getByTestId('recommended-selected')).toHaveText('healthy-0');
});

test('おすすめ: 全件失敗しても空のカードを残さない', async ({ page }) => {
	await page.getByRole('button', { name: 'all-failed', exact: true }).click();
	await expect(page.getByTestId('recommended').locator('button')).toHaveCount(0);
	await expect(page.getByText('データが取得できませんでした')).toHaveCount(0);
});

test('おすすめ: 読み込み中の追加・ドラッグを止め、古い失敗で次の候補を消さない', async ({ page }) => {
	await page.getByRole('button', { name: 'pending', exact: true }).click();
	const pending = page.getByTestId('recommended').getByRole('button', {
		name: '00-pending',
		exact: true
	});
	await expect(pending).toBeDisabled();
	await expect(pending).toHaveAttribute('draggable', 'false');
	await pending.click({ force: true });
	await pending.dispatchEvent('dragstart', {
		dataTransfer: await page.evaluateHandle(() => new DataTransfer())
	});
	await expect(page.getByTestId('recommended-selected')).toHaveText('none');
	await expect(page.getByTestId('recommended-dragging')).toHaveText('false');
	await page.getByRole('button', { name: 'healthy', exact: true }).click();
	await page.getByRole('button', { name: 'finish-pending', exact: true }).click();
	const healthy = page.getByTestId('recommended').getByRole('button', {
		name: '00-healthy-cover',
		exact: true
	});
	await expect(healthy).toBeEnabled();
	await healthy.click();
	await expect(page.getByTestId('recommended-selected')).toHaveText('healthy-cover');
});
