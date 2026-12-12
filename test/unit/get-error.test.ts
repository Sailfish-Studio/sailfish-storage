import {afterEach, expect, test, vi} from 'vitest';

import FetchTool from '../../src/FetchTool.ts';

const mockFetch = (): Promise<never> => Promise.reject(new Error('Intentional error for testing'));

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

test('get() returns a somewhat useful error message', async () => {
    vi.stubGlobal('fetch', mockFetch);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();

    const tool = new FetchTool();

    const promise = tool.get({
        url: 'https://example.com/1234.png'
    });
    const expectation = expect(promise).rejects.toThrow(
        /Storage request https:\/\/example\.com\/1234\.png failed: Error: Intentional error for testing/
    );
    await vi.runAllTimersAsync();
    await expectation;
    expect(warn).toHaveBeenCalled();
});
