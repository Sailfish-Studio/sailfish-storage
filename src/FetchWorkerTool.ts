import {Headers, applyMetadata} from './scratchFetch.ts';
import type {RequestConfig} from './FetchTool.ts';

interface FetchWorkerJob {
    id: string;
    resolve: (buffer: ArrayBuffer | null) => void;
    reject: (error: unknown) => void;
}

interface FetchWorkerResponse {
    id: string;
    buffer?: ArrayBuffer;
    error?: string;
}

interface FetchWorkerSupport {
    fetch: boolean;
}

interface FetchWorkerMessage {
    support?: FetchWorkerSupport;
    length?: number;
    [index: number]: FetchWorkerResponse | undefined;
}

/**
 * Get and send assets with a worker that uses fetch.
 */
class PrivateFetchWorkerTool {
    private static _instance: PrivateFetchWorkerTool | null = null;

    /**
     * What does the worker support of the APIs we need?
     */
    _workerSupport: FetchWorkerSupport;

    /**
     * A possible error occurred standing up the worker.
     */
    _supportError: unknown;

    /**
     * The worker that runs fetch and returns data for us.
     */
    worker: Worker | null;

    /**
     * A map of ids to fetch job objects.
     */
    jobs: Record<string, FetchWorkerJob>;

    constructor () {
        this._workerSupport = {
            fetch: typeof fetch !== 'undefined'
        };
        this._supportError = null;
        this.worker = null;
        this.jobs = {};

        try {
            if (this.isGetSupported) {
                // Vite 原生 worker 写法：new URL(..., import.meta.url) 让构建器
                // 识别这是 worker 入口并单独打包，不能用 webpack 的 worker-loader 语法。
                const worker = new Worker(
                    new URL('./FetchWorkerTool.worker.ts', import.meta.url),
                    {type: 'module'}
                );

                worker.addEventListener('message', ({data}: MessageEvent<FetchWorkerResponse[] | {support: FetchWorkerSupport}>) => {
                    if (!Array.isArray(data)) {
                        this._workerSupport = data.support;
                        return;
                    }
                    for (const message of data) {
                        const job = this.jobs[message.id];
                        if (job) {
                            if (message.error) {
                                job.reject(message.error);
                            } else {
                                job.resolve(message.buffer ?? null);
                            }
                            delete this.jobs[message.id];
                        }
                    }
                });

                this.worker = worker;
            }
        } catch (error) {
            this._supportError = error;
        }
    }

    /**
     * Is get supported?
     *
     * false if the environment does not workers, fetch, or fetch from inside a
     * worker. Finding out the worker supports fetch is asynchronous and will
     * guess that it does if the window does until the worker can inform us.
     * @returns Is get supported?
     */
    get isGetSupported (): boolean {
        return (
            typeof Worker !== 'undefined' &&
            this._workerSupport.fetch &&
            !this._supportError
        );
    }

    /**
     * Request data from a server with a worker using fetch.
     * @param reqConfig - Request configuration for data to get.
     * @returns Resolve to the data from the server.
     */
    get ({url, ...options}: RequestConfig): Promise<Uint8Array | null> {
        return new Promise<Uint8Array | null>((resolve, reject) => {
            const worker = this.worker;
            if (!worker) {
                reject(new Error('Fetch worker is not available'));
                return;
            }

            // TODO: Use a Scratch standard ID generator ...
            const id = Math.random().toString(16)
                .substring(2);
            const augmentedOptions = applyMetadata(
                Object.assign({method: 'GET'}, options)
            );
            // the Fetch spec says options.headers could be:
            // "A Headers object, an object literal, or an array of two-item arrays to set request's headers."
            // structured clone (postMessage) doesn't support Headers objects
            // so turn it into an array of two-item arrays to make it to the worker intact
            if (augmentedOptions && augmentedOptions.headers instanceof Headers) {
                augmentedOptions.headers = Array.from(augmentedOptions.headers.entries());
            }
            this.jobs[id] = {
                id,
                resolve: (body: ArrayBuffer | null) => resolve(body ? new Uint8Array(body) : null),
                reject
            };
            worker.postMessage({
                id,
                url,
                options: augmentedOptions
            });
        });
    }

    /**
     * Is sending supported? always false for FetchWorkerTool.
     * @returns Is sending supported?
     */
    get isSendSupported (): boolean {
        return false;
    }

    /**
     * Send data to a server.
     * @throws A not implemented error.
     */
    send (): never {
        throw new Error('Not implemented.');
    }

    /**
     * Return a static PrivateFetchWorkerTool instance on demand.
     * @returns A static PrivateFetchWorkerTool instance
     */
    static get instance (): PrivateFetchWorkerTool {
        if (!PrivateFetchWorkerTool._instance) {
            PrivateFetchWorkerTool._instance = new PrivateFetchWorkerTool();
        }
        return PrivateFetchWorkerTool._instance;
    }
}

/**
 * Get and send assets with a worker that uses fetch.
 */
class PublicFetchWorkerTool {
    /**
     * Shared instance of an internal worker. PublicFetchWorkerTool proxies
     * it.
     */
    inner: PrivateFetchWorkerTool;

    constructor () {
        this.inner = PrivateFetchWorkerTool.instance;
    }

    /**
     * Is get supported?
     * @returns Is get supported?
     */
    get isGetSupported (): boolean {
        return this.inner.isGetSupported;
    }

    /**
     * Request data from a server with a worker that uses fetch.
     * @param reqConfig - Request configuration for data to get.
     * @returns Resolve to the data from the server.
     */
    get (reqConfig: RequestConfig): Promise<Uint8Array | null> {
        return this.inner.get(reqConfig);
    }

    /**
     * Is sending supported?
     * @returns Is sending supported?
     */
    get isSendSupported (): boolean {
        return false;
    }

    /**
     * Send data to a server with a worker that uses fetch.
     * @throws A not implemented error.
     */
    send (): never {
        throw new Error('Not implemented.');
    }
}

export default PublicFetchWorkerTool;
