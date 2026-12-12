import BuiltinHelper from './BuiltinHelper.ts';
import WebHelper from './WebHelper.ts';
import md5, {type Md5Input} from './md5.ts';

import _Asset from './Asset.ts';
import _AssetType, {type AssetType as AssetTypeRecord} from './AssetType.ts';
import _DataFormat, {type DataFormatValue} from './DataFormat.ts';
import _scratchFetch from './scratchFetch.ts';
import type Helper from './Helper.ts';
import type {UrlFunction} from './WebHelper.ts';

interface HelperRecord {
    helper: Helper;
    priority: number;
}

class ScratchStorage {
    defaultAssetId: Record<string, string>;
    builtinHelper: BuiltinHelper;
    webHelper: WebHelper;
    _helpers: HelperRecord[];

    constructor () {
        this.defaultAssetId = {};

        this.builtinHelper = new BuiltinHelper(this);
        this.webHelper = new WebHelper(this);
        this.builtinHelper.registerDefaultAssets();

        this._helpers = [
            {
                helper: this.builtinHelper,
                priority: 100
            },
            {
                helper: this.webHelper,
                priority: -100
            }
        ];
    }

    /**
     * Compute the MD5 hash of some data.
     * @param data Data to hash. Strings are encoded as UTF-8.
     * @returns Lowercase hex MD5 digest.
     */
    md5 (data: Md5Input): string {
        return md5(data);
    }

    /**
     * @return the `Asset` class constructor.
     */
    get Asset (): typeof _Asset {
        return _Asset;
    }

    /**
     * @return the list of supported asset types.
     */
    get AssetType (): typeof _AssetType {
        return _AssetType;
    }

    /**
     * @return the list of supported data formats.
     */
    get DataFormat (): typeof _DataFormat {
        return _DataFormat;
    }

    /**
     * Access the `scratchFetch` module within this library.
     * @return the scratchFetch module, with properties for `scratchFetch`, `setMetadata`, etc.
     */
    get scratchFetch (): typeof _scratchFetch {
        return _scratchFetch;
    }

    /**
     * @deprecated Please use the `Asset` member of a storage instance instead.
     * @return the `Asset` class constructor.
     */
    static get Asset (): typeof _Asset {
        return _Asset;
    }

    /**
     * @deprecated Please use the `AssetType` member of a storage instance instead.
     * @return the list of supported asset types.
     */
    static get AssetType (): typeof _AssetType {
        return _AssetType;
    }

    /**
     * Add a storage helper to this manager. Helpers with a higher priority number will be checked first when loading
     * or storing assets. For comparison, the helper for built-in assets has `priority=100` and the default web helper
     * has `priority=-100`. The relative order of helpers with equal priorities is undefined.
     * @param helper - the helper to be added.
     * @param priority - the priority for this new helper (default: 0).
     */
    addHelper (helper: Helper, priority = 0): void {
        this._helpers.push({helper, priority});
        this._helpers.sort((a, b) => b.priority - a.priority);
    }

    /**
     * Synchronously fetch a cached asset from built-in storage. Assets are cached when they are loaded.
     * @param assetId - The id of the asset to fetch.
     * @returns The asset, if it exists.
     */
    get (assetId: string | null): _Asset | null {
        return this.builtinHelper.get(assetId);
    }

    /**
     * Deprecated API for caching built-in assets. Use createAsset.
     * @param assetType - The type of the asset to cache.
     * @param dataFormat - The dataFormat of the data for the cached asset.
     * @param data - The data for the cached asset.
     * @param id - The id for the cached asset.
     * @returns The calculated id of the cached asset, or the supplied id if the asset is mutable.
     */
    cache (assetType: AssetTypeRecord, dataFormat: DataFormatValue, data: Uint8Array, id: string): string {
        return this.builtinHelper._store(assetType, dataFormat, data, id);
    }

    /**
     * Construct an Asset, and optionally generate an md5 hash of its data to create an id
     * @param assetType - The type of the asset to cache.
     * @param dataFormat - The dataFormat of the data for the cached asset.
     * @param data - The data for the cached asset.
     * @param id - The id for the cached asset.
     * @param generateId - flag to set id to an md5 hash of data if `id` isn't supplied
     * @returns generated Asset with `id` attribute set if not supplied
     */
    createAsset (
        assetType: AssetTypeRecord,
        dataFormat: DataFormatValue,
        data: Uint8Array,
        id?: string | null,
        generateId?: boolean
    ): _Asset {
        if (!dataFormat) {
            throw new Error('Tried to create asset without a dataFormat');
        }
        return new _Asset(assetType, id ?? null, dataFormat, data, generateId);
    }

    /**
     * Register a web-based source for assets. Sources will be checked in order of registration.
     * @param types - The types of asset provided by this source.
     * @param getFunction - A function which computes a GET URL from an Asset.
     * @param createFunction - A function which computes a POST URL for asset data.
     * @param updateFunction - A function which computes a PUT URL for asset data.
     */
    addWebStore (
        types: AssetTypeRecord[],
        getFunction?: UrlFunction,
        createFunction?: UrlFunction,
        updateFunction?: UrlFunction
    ): void {
        this.webHelper.addStore(types, getFunction, createFunction, updateFunction);
    }

    /**
     * Register a web-based source for assets. Sources will be checked in order of registration.
     * @deprecated Please use addWebStore
     * @param types - The types of asset provided by this source.
     * @param urlFunction - A function which computes a GET URL from an Asset.
     */
    addWebSource (types: AssetTypeRecord[], urlFunction: UrlFunction): void {
        this.addWebStore(types, urlFunction);
    }

    /**
     * TODO: Should this be removed in favor of requesting an asset with `null` as the ID?
     * @param type - Get the default ID for assets of this type.
     * @return The ID of the default asset of the given type, if any.
     */
    getDefaultAssetId (type: AssetTypeRecord): string | undefined {
        if (Object.prototype.hasOwnProperty.call(this.defaultAssetId, type.name)) {
            return this.defaultAssetId[type.name];
        }
        return undefined;
    }

    /**
     * Set the default ID for a particular type of asset. This default asset will be used if a requested asset cannot
     * be found and automatic fallback is enabled. Ideally this should be an asset that is available locally or even
     * one built into this module.
     * TODO: Should this be removed in favor of requesting an asset with `null` as the ID?
     * @param type - The type of asset for which the default will be set.
     * @param id - The default ID to use for this type of asset.
     */
    setDefaultAssetId (type: AssetTypeRecord, id: string): void {
        this.defaultAssetId[type.name] = id;
    }

    /**
     * Fetch an asset by type & ID.
     * @param assetType - The type of asset to fetch. This also determines which asset store to use.
     * @param assetId - The ID of the asset to fetch: a project ID, MD5, etc.
     * @param dataFormat - Optional: load this format instead of the AssetType's default.
     * @return A promise for the requested Asset.
     *   If the promise is resolved with non-null, the value is the requested asset.
     *   If the promise is resolved with null, the desired asset could not be found with the current asset sources.
     *   If the promise is rejected, there was an error on at least one asset source. HTTP 404 does not count as an
     *   error here, but (for example) HTTP 403 does.
     */
    load (
        assetType: AssetTypeRecord,
        assetId: string | null,
        dataFormat?: DataFormatValue
    ): Promise<_Asset | null> {
        const helpers = this._helpers.map(x => x.helper);
        const errors: unknown[] = [];
        const format = dataFormat || assetType.runtimeFormat;

        let helperIndex = 0;
        const tryNextHelper = (error?: unknown): Promise<_Asset | null> => {
            if (error !== undefined) { // Track the error, but continue looking
                errors.push(error);
            }

            const helper = helpers[helperIndex++];

            if (helper) {
                const loading = helper.load(assetType, assetId, format);
                if (loading === null) {
                    return tryNextHelper();
                }
                // Note that other attempts may have logged errors; if this succeeds they will be suppressed.
                return loading
                    // TODO: maybe some types of error should prevent trying the next helper?
                    .catch(tryNextHelper);
            } else if (errors.length > 0) {
                // We looked through all the helpers and couldn't find the asset, AND
                // at least one thing went wrong while we were looking.
                return Promise.reject(errors);
            }

            // Nothing went wrong but we couldn't find the asset.
            return Promise.resolve(null);
        };

        return tryNextHelper();
    }

    /**
     * Store an asset by type & ID.
     * @param assetType - The type of asset to fetch. This also determines which asset store to use.
     * @param dataFormat - Optional: load this format instead of the AssetType's default.
     * @param data - Data to store for the asset
     * @param assetId - The ID of the asset to fetch: a project ID, MD5, etc.
     * @return A promise for asset metadata
     */
    store (
        assetType: AssetTypeRecord,
        dataFormat: DataFormatValue | null | undefined,
        data: Uint8Array,
        assetId?: string | null
    ): Promise<unknown> {
        const format = dataFormat || assetType.runtimeFormat;
        return new Promise(
            (resolve, reject) =>
                this.webHelper.store(assetType, format, data, assetId)
                    .then(body => {
                        const record = body as {id?: string};
                        this.builtinHelper._store(assetType, format, data, record.id);
                        return resolve(body);
                    })
                    .catch(error => reject(error))
        );
    }
}

export default ScratchStorage;
