import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const landxmlRequire = createRequire(require.resolve('landxml'));
const workerRequire = createRequire(landxmlRequire.resolve('easy-web-worker'));
const { CancelablePromise, isCancelablePromise } = workerRequire(
	'cancelable-promise-jq'
) as typeof import('cancelable-promise-jq');

describe('LandXML worker promise compatibility', () => {
	it('resolves the legacy peer name to the declared replacement and completes a promise', async () => {
		expect(workerRequire.resolve('cancelable-promise-jq')).toBe(
			require.resolve('cancelable-promise-jq')
		);
		const promise = new CancelablePromise<string>((resolve) => resolve('test-result'));
		expect(isCancelablePromise(promise)).toBe(true);
		await expect(promise).resolves.toBe('test-result');
		expect(promise.status).toBe('resolved');
	});

	it('notifies cancellation and rejects with its reason', async () => {
		const onCancel = vi.fn();
		const promise = new CancelablePromise(() => {});
		promise.onCancel(onCancel);
		const rejection = expect(promise).rejects.toBe('test-cancel');
		promise.cancel('test-cancel');
		await rejection;
		expect(onCancel).toHaveBeenCalledWith('test-cancel');
		expect(promise.status).toBe('canceled');
	});
});
