import isNullResponse from './isNullResponse.ts';
import saferFetch from './safer-fetch.ts';

/**
 * Minimal view of the dedicated worker global scope. The DOM lib does not include
 * `DedicatedWorkerGlobalScope`, and this module is only ever loaded in a worker, so we
 * describe just the two methods used here.
 */
interface WorkerScope {
    postMessage (message: unknown, transfer?: Transferable[]): void;
    addEventListener (type: 'message', listener: (event: MessageEvent<Job>) => void): void;
}

interface Job {
    id: string;
    url: string;
    options?: RequestInit;
}

interface CompletedJob {
    id: string;
    buffer?: ArrayBuffer;
    error?: string;
}

const scope = globalThis as unknown as WorkerScope;

const complete: CompletedJob[] = [];

let timeoutId: ReturnType<typeof setTimeout> | null = null;

const checkCompleted = (): void => {
    if (timeoutId) {
        return;
    }
    timeoutId = setTimeout(() => {
        timeoutId = null;
        if (complete.length) {
            // Send our chunk of completed requests and instruct postMessage to
            // transfer the buffers instead of copying them.
            scope.postMessage(
                complete.slice(),
                // Instruct postMessage that these buffers in the sent message
                // should use their Transferable trait. After the postMessage
                // call the "buffers" will still be in complete if you looked,
                // but they will all be length 0 as the data they reference has
                // been sent to the window. This lets us send a lot of data
                // without the normal postMessage behaviour of making a copy of
                // all of the data for the window.
                complete.map(response => response.buffer).filter((buffer): buffer is ArrayBuffer => Boolean(buffer))
            );
            complete.length = 0;
        }
    });
};

/**
 * Receive a job from the parent and fetch the requested data.
 * @param event The message event containing a job id, url, and options descriptor to perform.
 */
const onMessage = ({data: job}: MessageEvent<Job>): void => {
    saferFetch(job.url, job.options)
        .then(result => {
            if (result.ok) {
                return result.arrayBuffer();
            }
            if (isNullResponse(result)) {
                return null;
            }
            return Promise.reject(result.status);
        })
        .then(buffer => complete.push({id: job.id, buffer: buffer ?? undefined}))
        .catch((error: unknown) => complete.push({
            id: job.id,
            error: error instanceof Error ? error.message : `Failed request: ${job.url}`
        }))
        .then(checkCompleted);
};

// fetch is always supported in modern browsers; the worker only tells the parent what it can do.
scope.postMessage({support: {fetch: true}});
scope.addEventListener('message', onMessage);
