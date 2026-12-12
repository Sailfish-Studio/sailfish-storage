import {afterEach, expect, test, vi} from 'vitest';

import FetchTool from '../../src/FetchTool.ts';

let attempt = 0;
const mockFetch = (): Promise<{ok: boolean; arrayBuffer: () => Promise<ArrayBuffer>}> => {
    attempt++;
    if (attempt === 1) {
        // eslint-disable-next-line prefer-promise-reject-errors
        return Promise.reject('Intentional error for testing');
    }
    return Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new Uint8Array([100, 101, 102, 103]).buffer)
    });
};

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

test('get() retries on error', async () => {
    vi.stubGlobal('fetch', mockFetch);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();

    const tool = new FetchTool();
    const promise = tool.get({url: 'url'});
    const expectation = expect(promise).resolves.toEqual(new Uint8Array([100, 101, 102, 103]));
    await vi.runAllTimersAsync();
    await expectation;
});
