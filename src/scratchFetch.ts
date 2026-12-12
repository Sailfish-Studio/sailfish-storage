/**
 * Metadata header names.
 * The enum value is the name of the associated header.
 */
const RequestMetadata = {
    /** The ID of the project associated with this request */
    ProjectId: 'X-Project-ID',
    /** The ID of the project run associated with this request */
    RunId: 'X-Run-ID'
} as const;

export type RequestMetadataName = (typeof RequestMetadata)[keyof typeof RequestMetadata];

/**
 * Global Headers constructor. Modern browsers and Node.js >= 18 have it globally;
 * this replaces the `cross-fetch` ponyfill.
 */
const Headers = globalThis.Headers;

/**
 * Metadata headers for requests.
 */
const metadata = new Headers();

/**
 * Narrow view of the global scope that only includes what we need, so this module
 * can be typechecked in both DOM and Node environments.
 */
const getGlobalSelf = (): {location?: {search?: string}} | undefined =>
    (globalThis as {self?: {location?: {search?: string}}}).self;

/**
 * Check if there is any metadata to apply.
 * @returns true if `metadata` has contents, or false if it is empty.
 */
const hasMetadata = (): boolean => {
    const globalSelf = getGlobalSelf();
    const searchParams = (
        globalSelf &&
        globalSelf.location &&
        globalSelf.location.search &&
        globalSelf.location.search.split(/[?&]/)
    ) || [];
    if (!searchParams.includes('scratchMetadata=1')) {
        // for now, disable this feature unless scratchMetadata=1
        // TODO: remove this check once we're sure the feature works correctly in production
        return false;
    }
    for (const _entry of metadata) {
        return true;
    }
    return false;
};

/**
 * Non-destructively merge any metadata state (if any) with the provided options object (if any).
 * If there is metadata state but no options object is provided, make a new object.
 * If there is no metadata state, return the provided options parameter without modification.
 * If there is metadata and an options object is provided, modify a copy and return it.
 * Headers in the provided options object may override headers generated from metadata state.
 * @param options The initial request options. May be null or undefined.
 * @returns the provided options parameter without modification, or a new options object.
 */
const applyMetadata = (options?: RequestInit): RequestInit | undefined => {
    if (hasMetadata()) {
        const augmentedOptions: RequestInit = Object.assign({}, options);
        augmentedOptions.headers = new Headers(metadata);
        if (options && options.headers) {
            // the Fetch spec says options.headers could be:
            // "A Headers object, an object literal, or an array of two-item arrays to set request's headers."
            // turn it into a Headers object to be sure of how to interact with it
            const overrideHeaders = options.headers instanceof Headers ?
                options.headers : new Headers(options.headers);
            for (const [name, value] of overrideHeaders.entries()) {
                augmentedOptions.headers.set(name, value);
            }
        }
        return augmentedOptions;
    }
    return options;
};

/**
 * Make a network request.
 * This is a wrapper for the global fetch method, adding some Scratch-specific functionality.
 * @param resource The resource to fetch.
 * @param options Optional object containing custom settings for this request.
 * @see {@link https://developer.mozilla.org/docs/Web/API/fetch} for more about the fetch API.
 * @returns A promise for the response to the request.
 */
const scratchFetch = (resource: RequestInfo | URL, options?: RequestInit): Promise<Response> => {
    const augmentedOptions = applyMetadata(options);
    return fetch(resource, augmentedOptions);
};

/**
 * Set the value of a named request metadata item.
 * Setting the value to `null` or `undefined` will NOT remove the item.
 * Use `unsetMetadata` for that.
 * @param name The name of the metadata item to set.
 * @param value The value to set (will be converted to a string).
 */
const setMetadata = (name: RequestMetadataName | string, value: unknown): void => {
    metadata.set(name, String(value));
};

/**
 * Remove a named request metadata item.
 * @param name The name of the metadata item to remove.
 */
const unsetMetadata = (name: RequestMetadataName | string): void => {
    metadata.delete(name);
};

/**
 * Retrieve a named request metadata item.
 * Only for use in tests.
 * @param name The name of the metadata item to retrieve.
 * @returns The value of the metadata item, or `null` if it was not found.
 */
export const getMetadata = (name: string): string | null => metadata.get(name);

const scratchFetchModule = {
    default: scratchFetch,

    Headers,
    RequestMetadata,
    applyMetadata,
    scratchFetch,
    setMetadata,
    unsetMetadata,
    getMetadata
};

export {Headers, RequestMetadata, applyMetadata, scratchFetch, setMetadata, unsetMetadata};
export default scratchFetchModule;
