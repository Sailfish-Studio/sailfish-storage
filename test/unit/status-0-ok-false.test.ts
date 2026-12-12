import {afterEach, expect, test, vi} from 'vitest';

import FetchTool from '../../src/FetchTool.ts';

afterEach(() => {
    vi.unstubAllGlobals();
});

const mockFetch = (): Promise<{
    ok: boolean;
    status: number;
    arrayBuffer: () => Promise<ArrayBuffer>;
}> => Promise.resolve({
    // This is what fetch() resolves with in a WKWebView when requesting a file: URL from a file: URL.
    ok: false,
    status: 0,
    arrayBuffer: () => Promise.resolve(new Uint8Array([10, 20, 30, 40]).buffer)
});

test('get() returns success for status: 0, ok: false', async () => {
    vi.stubGlobal('fetch', mockFetch);
    const tool = new FetchTool();
    const result = await tool.get({url: 'url'});
    expect(result).toEqual(new Uint8Array([10, 20, 30, 40]));
});
