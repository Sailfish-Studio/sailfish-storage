import {scratchFetch} from './scratchFetch.ts';

// This throttles and retries scratchFetch() to mitigate the effect of random network errors and
// random browser errors (especially in Chrome)

interface QueueEntry {
    resolve: (response: Response) => void;
    reject: (reason: unknown) => void;
    url: string;
    options?: RequestInit;
}

let currentFetches = 0;
const queue: QueueEntry[] = [];

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

const startNextFetch = ({resolve, reject, url, options}: QueueEntry): void => {
    let failedAttempts = 0;

    /**
     * @param result From fetch()
     */
    const done = (result: Response): void => {
        // In macOS WKWebView, requests to file:// URLs return status: 0 and ok: false when they succeed, so we'll
        // mess with the object so everyone that uses this realizes it succeeded.
        // If the requests failed (because the file didn't exist) then fetch() rejects instead.
        if (result.status === 0) {
            Object.defineProperty(result, 'ok', {
                value: true
            });
            Object.defineProperty(result, 'status', {
                value: 200
            });
        }

        currentFetches--;
        checkStartNextFetch();
        resolve(result);
    };

    const fail = (error: Error): void => {
        currentFetches--;
        checkStartNextFetch();
        reject(error);
    };

    const attemptToFetch = (): Promise<void> => scratchFetch(url, options)
        .then(done)
        .catch((error: unknown) => {
            // If fetch() errors, it means there was a network error of some sort.
            // This is worth retrying, especially as some browser will randomly fail requests
            // if we send too many at once (as we do).

            console.warn(`Attempt to fetch ${url} failed`, error);

            if (failedAttempts < 2) {
                failedAttempts++;
                return sleep((failedAttempts + Math.random() - 1) * 5000).then(attemptToFetch);
            }

            // The fetch() error is usually very generic, so we'll add enough information
            // to possibly be useful.
            fail(new Error(`Storage request ${url} failed: ${String(error)}`));
            return undefined;
        });

    void attemptToFetch();
};

const checkStartNextFetch = (): void => {
    if (currentFetches < 100 && queue.length > 0) {
        currentFetches++;
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        startNextFetch(queue.shift()!);
    }
};

const saferFetch = (url: string, options?: RequestInit): Promise<Response> => new Promise((resolve, reject) => {
    queue.push({resolve, reject, url, options});
    checkStartNextFetch();
});

export default saferFetch;
