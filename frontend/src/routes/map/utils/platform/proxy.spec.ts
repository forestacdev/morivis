import { EventEmitter } from 'node:events';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildViteProxyConfig, devProxyTransform } from './proxy';

const origin = 'https://test-app.invalid';
const target = 'https://test-tiles.invalid';
const env = { PUBLIC_BASE_PATH: target, DEV_CORS_ORIGIN: origin };

const setup = () => {
	const rule = buildViteProxyConfig(env)['/api/cloudfront-assets'];
	const proxy = new EventEmitter();
	rule.configure!(proxy as Parameters<NonNullable<typeof rule.configure>>[0], rule);
	const exchange = (
		allowOrigin?: string,
		method = 'GET',
		statusCode = 200,
		path = '/test-layer/0/0/0.png?token=test-secret'
	) => {
		// ソケットを接続せず、http-proxyのイベント境界とHTTP応答だけを検証する。
		const request = new IncomingMessage(new Socket());
		request.method = method;
		request.url = path;
		const upstream = new IncomingMessage(new Socket());
		upstream.statusCode = statusCode;
		upstream.headers = {
			'content-type': 'image/png',
			'content-length': '4',
			'cache-control': 'public, max-age=3600',
			...(allowOrigin === undefined ? {} : { 'access-control-allow-origin': allowOrigin })
		};
		const response = new ServerResponse(request);
		const writeHead = vi.spyOn(response, 'writeHead');
		const end = vi.spyOn(response, 'end');
		const outgoing = {
			setHeader: vi.fn(),
			removeHeader: vi.fn()
		};
		proxy.emit('proxyReq', outgoing, request, response);
		proxy.emit('proxyRes', upstream, request, response);
		return { outgoing, response, upstream, writeHead, end };
	};
	return { rule, exchange };
};

afterEach(() => vi.restoreAllMocks());

describe('開発プロキシの本番Origin検査', () => {
	it('本番Originを送り、Cookieと条件付きGETのヘッダーを除く', () => {
		const { outgoing } = setup().exchange('*');
		expect(outgoing.setHeader).toHaveBeenCalledWith('Origin', origin);
		expect(outgoing.removeHeader.mock.calls.map(([name]) => name)).toEqual([
			'cookie',
			'if-none-match',
			'if-modified-since'
		]);
	});

	it.each(['*', origin])('許可ヘッダー %s は本文・ヘッダーの通常転送を妨げない', value => {
		const { response, upstream, end } = setup().exchange(value);
		expect(response.headersSent).toBe(false);
		expect(end).not.toHaveBeenCalled();
		expect(upstream.destroyed).toBe(false);
		expect(upstream.headers['content-type']).toBe('image/png');
		expect(upstream.headers['access-control-allow-origin']).toBe(value);
	});

	it.each([
		undefined,
		'https://test-other.invalid',
		'http://localhost:5173',
		'null',
		`${origin}, *`,
		`${origin}, ${origin}`
	])('不許可のヘッダー %j は200でも502にし、画像の転送を止める', value => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { response, upstream, writeHead, end } = setup().exchange(value);
		expect(response.statusCode).toBe(502);
		expect(response.finished).toBe(true);
		expect(upstream.destroyed).toBe(true);
		expect(writeHead).toHaveBeenCalledWith(
			502,
			expect.objectContaining({
				'Cache-Control': 'no-store',
				'X-Morivis-Cors-Error': 'production-origin-not-allowed'
			})
		);
		const body = String(end.mock.calls[0][0]);
		expect(JSON.parse(body)).toMatchObject({
			error: 'DEV_PROXY_CORS',
			upstreamStatus: 200,
			url: `${target}/test-layer/0/0/0.png`
		});
		expect(body).not.toContain('test-secret');
		expect(warn.mock.calls[0][0]).not.toContain('test-secret');
	});

	it('連続する不許可タイルはすべて止め、同じ理由の警告は一度だけ出す', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { exchange } = setup();
		expect(exchange().response.statusCode).toBe(502);
		expect(exchange(undefined, 'GET', 200, '/test-layer/1/0/0.png').response.statusCode).toBe(
			502
		);
		expect(warn).toHaveBeenCalledOnce();
	});

	it('HEADにもOriginと許可検査を適用する', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { outgoing, response } = setup().exchange(undefined, 'HEAD');
		expect(outgoing.setHeader).toHaveBeenCalledWith('Origin', origin);
		expect(response.statusCode).toBe(502);
	});

	it.each(['POST', 'OPTIONS'])('%sはこの検査で書き換えない', method => {
		const { outgoing, end, upstream } = setup().exchange(undefined, method);
		expect(outgoing.setHeader).not.toHaveBeenCalled();
		expect(outgoing.removeHeader).not.toHaveBeenCalled();
		expect(end).not.toHaveBeenCalled();
		expect(upstream.destroyed).toBe(false);
	});

	it.each([206, 404, 503])('CORSで許可されたHTTP %sは通常の応答として渡す', status => {
		const { upstream, end } = setup().exchange('*', 'GET', status);
		expect(upstream.statusCode).toBe(status);
		expect(end).not.toHaveBeenCalled();
	});

	it.each([origin, 'http://localhost:9000', 'http://127.0.0.1:9000', 'http://[::1]:9000'])(
		'本番同一Originまたはローカル配信 %s は検査対象外',
		base => {
			const rule =
				buildViteProxyConfig({ ...env, PUBLIC_BASE_PATH: base })['/api/cloudfront-assets'];
			expect(rule.configure).toBeUndefined();
		}
	);

	it('URLの変換とrewriteでパス・クエリを保持する', () => {
		const { rule } = setup();
		const url = `${target}/test-layer/{z}/{x}/{y}.png?test=value`;
		const proxied = devProxyTransform(url, env).url;
		expect(proxied).toBe('/api/cloudfront-assets/test-layer/{z}/{x}/{y}.png?test=value');
		expect(rule.rewrite(proxied)).toBe('/test-layer/{z}/{x}/{y}.png?test=value');
	});

	it('不正な検査Originでは起動時に失敗する', () => {
		expect(() => buildViteProxyConfig({ ...env, DEV_CORS_ORIGIN: 'test-invalid' })).toThrow();
		expect(() => buildViteProxyConfig({ ...env, DEV_CORS_ORIGIN: 'file:///test' })).toThrow();
	});
});
