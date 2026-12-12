import knownAssets from './known-assets.ts';

export const successText = 'successful response';

export interface MockFetchTestData {
    headers?: Headers;
    headersCount?: number;
}

export type MockFetchRequestInit = RequestInit & {
    mockFetchTestData?: MockFetchTestData;
};

/**
 * The Response-like object returned by mockFetch.
 */
export interface MockFetchResponse {
    /** True if the simulated request was successful, false otherwise. */
    ok: boolean;
    /** The HTTP status code of the simulated request. */
    status: number;
    /** A success string if the simulated request succeeded, undefined otherwise. */
    text?: () => Promise<string>;
    /** Same as `text`, but encoded with UTF-8 if present. */
    arrayBuffer?: () => Promise<ArrayBuffer>;
}

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer =>
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

/**
 * Mock the 'fetch' method from browsers.
 * @param resource The (mock) resource to fetch, which will determine the response.
 * @param options Optional object containing custom settings for this request.
 * @returns A promise for a Response-like object. Does not fully implement Response.
 */
export const mockFetch = (
    resource: RequestInfo | URL,
    options?: MockFetchRequestInit
): Promise<MockFetchResponse> => {
    const results: MockFetchResponse = {
        ok: false,
        status: 0
    };
    if (options?.mockFetchTestData) {
        const headers = new Headers(options.headers);
        options.mockFetchTestData.headers = headers;
        options.mockFetchTestData.headersCount = Array.from(headers).length;
    }

    const key = typeof resource === 'string' ? resource : String(resource);
    const assetInfo = knownAssets[key];
    if (assetInfo) {
        results.ok = true;
        results.status = 200;
        results.arrayBuffer = () => Promise.resolve(assetInfo.content);
    } else {
        switch (resource) {
        case '200':
            results.ok = true;
            results.status = 200;
            results.text = () => Promise.resolve(successText);
            results.arrayBuffer = () => Promise.resolve(toArrayBuffer(new TextEncoder().encode(successText)));
            break;
        case '404':
            results.ok = false;
            results.status = 404;
            break;
        case '500':
            results.ok = false;
            results.status = 500;
            break;
        default:
            throw new Error(`mockFetch doesn't know how to download: ${key}`);
        }
    }
    return Promise.resolve(results);
};
