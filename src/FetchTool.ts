import {scratchFetch} from './scratchFetch.ts';
import saferFetch from './safer-fetch.ts';
import isNullResponse from './isNullResponse.ts';

/**
 * Configuration for a fetch request to an asset store. The `url` is required; every other
 * property is forwarded to the underlying `fetch()` call.
 */
export interface RequestConfig extends RequestInit {
    url: string;
}

/**
 * Configuration for sending asset data.
 */
export interface SendRequestConfig extends RequestConfig {
    withCredentials?: boolean;
}

/**
 * Get and send assets with the fetch standard web api.
 */
class FetchTool {
    /**
     * Is get supported?
     * Always true for `FetchTool` because `scratchFetch` ponyfills `fetch` if necessary.
     * @returns Is get supported?
     */
    get isGetSupported (): boolean {
        return true;
    }

    /**
     * Request data from a server with fetch.
     * @param reqConfig - Request configuration for data to get.
     * @returns Resolve to the data from the server.
     */
    get ({url, ...options}: RequestConfig): Promise<Uint8Array | null> {
        return saferFetch(url, Object.assign({method: 'GET'}, options))
            .then(result => {
                if (result.ok) {
                    return result.arrayBuffer().then(b => new Uint8Array(b));
                }
                if (isNullResponse(result)) {
                    return null;
                }
                throw result.status; // TODO: we should throw a proper error
            });
    }

    /**
     * Is sending supported?
     * Always true for `FetchTool` because `scratchFetch` ponyfills `fetch` if necessary.
     * @returns Is sending supported?
     */
    get isSendSupported (): boolean {
        return true;
    }

    /**
     * Send data to a server with fetch.
     * @param reqConfig - Request configuration for data to send.
     * @returns Server returned metadata.
     */
    send ({url, withCredentials = false, ...options}: SendRequestConfig): Promise<string> {
        return scratchFetch(url, Object.assign({
            credentials: withCredentials ? 'include' : 'omit'
        }, options))
            .then(response => {
                if (response.ok) {
                    return response.text();
                }
                throw response.status;
            });
    }
}

export default FetchTool;
