import Asset from './Asset.ts';
import Helper from './Helper.ts';
import ProxyTool from './ProxyTool.ts';
import type {AssetType} from './AssetType.ts';
import type {DataFormatValue} from './DataFormat.ts';
import type {RequestConfig} from './FetchTool.ts';
import type ScratchStorage from './ScratchStorage.ts';

/**
 * A function which computes a URL (or fetch configuration) from asset information.
 */
export type UrlFunction = (asset: Asset) => string | RequestConfig | false;

export interface StoreRecord {
    /** The types of asset provided by this store, from AssetType's name field. */
    types: string[];
    /** A function which computes a URL from an Asset. */
    get?: UrlFunction;
    /** A function which computes a URL from an Asset. */
    create?: UrlFunction;
    /** A function which computes a URL from an Asset. */
    update?: UrlFunction;
}

const ensureRequestConfig = (reqConfig: string | RequestConfig | false): RequestConfig | false => {
    if (reqConfig === false) {
        return false;
    }
    if (typeof reqConfig === 'string') {
        return {
            url: reqConfig
        };
    }
    return reqConfig;
};

const isRecord = (value: unknown): value is Record<string, unknown> => (
    typeof value === 'object' && value !== null
);

class WebHelper extends Helper {
    /**
     * Registered asset stores.
     */
    stores: StoreRecord[];

    /**
     * Set of tools to best load many assets in parallel. If one tool
     * cannot be used, it will use the next.
     */
    assetTool: ProxyTool;

    /**
     * Set of tools to best load project data in parallel with assets. This
     * tool set prefers tools that are immediately ready. Some tools have
     * to initialize before they can load files.
     */
    projectTool: ProxyTool;

    constructor (parent: ScratchStorage) {
        super(parent);
        this.stores = [];
        this.assetTool = new ProxyTool();
        this.projectTool = new ProxyTool(ProxyTool.TOOL_FILTER.READY);
    }

    /**
     * Register a web-based source for assets. Sources will be checked in order of registration.
     * @deprecated Please use addStore
     * @param types - The types of asset provided by this source.
     * @param urlFunction - A function which computes a URL from an Asset.
     */
    addSource (types: AssetType[], urlFunction: UrlFunction): void {
        this.addStore(types, urlFunction);
    }

    /**
     * Register a web-based store for assets. Sources will be checked in order of registration.
     * @param types - The types of asset provided by this store.
     * @param getFunction - A function which computes a GET URL for an Asset
     * @param createFunction - A function which computes a POST URL for an Asset
     * @param updateFunction - A function which computes a PUT URL for an Asset
     */
    addStore (
        types: AssetType[],
        getFunction?: UrlFunction,
        createFunction?: UrlFunction,
        updateFunction?: UrlFunction
    ): void {
        this.stores.push({
            types: types.map(assetType => assetType.name),
            get: getFunction,
            create: createFunction,
            update: updateFunction
        });
    }

    /**
     * Fetch an asset but don't process dependencies.
     * @param assetType - The type of asset to fetch.
     * @param assetId - The ID of the asset to fetch: a project ID, MD5, etc.
     * @param dataFormat - The file format / file extension of the asset to fetch: PNG, JPG, etc.
     * @return A promise for the contents of the asset.
     */
    override load (
        assetType: AssetType,
        assetId: string | null,
        dataFormat?: DataFormatValue
    ): Promise<Asset | null> {
        /** List of errors encountered while attempting to load the asset. */
        const errors: unknown[] = [];
        const stores = this.stores.slice()
            .filter(store => store.types.indexOf(assetType.name) >= 0);

        // New empty asset but it doesn't have data yet
        const asset = new Asset(assetType, assetId, dataFormat);

        const format = dataFormat ?? assetType.runtimeFormat;

        let tool = this.assetTool;
        if (assetType.name === 'Project') {
            tool = this.projectTool;
        }

        let storeIndex = 0;
        const tryNextSource = (err?: unknown): Promise<Asset | null> => {
            if (err !== undefined) {
                errors.push(err);
            }
            const store = stores[storeIndex++];

            const reqConfigFunction = store && store.get;

            if (reqConfigFunction) {
                const reqConfig = ensureRequestConfig(reqConfigFunction(asset));
                if (reqConfig === false) {
                    return tryNextSource();
                }

                return tool.get(reqConfig)
                    .then(body => {
                        if (body) {
                            asset.setData(body, format);
                            return asset;
                        }
                        return tryNextSource();
                    })
                    .catch(tryNextSource);
            } else if (errors.length > 0) {
                return Promise.reject(errors);
            }

            // no stores matching asset
            return Promise.resolve(null);
        };

        return tryNextSource();
    }

    /**
     * Create or update an asset with provided data. The create function is called if no asset id is provided
     * @param assetType - The type of asset to create or update.
     * @param dataFormat - DataFormat of the data for the stored asset.
     * @param data - The data for the cached asset.
     * @param assetId - The ID of the asset to fetch: a project ID, MD5, etc.
     * @return A promise for the response from the create or update request
     */
    store (
        assetType: AssetType,
        dataFormat: DataFormatValue,
        data: Uint8Array,
        assetId?: string | null
    ): Promise<unknown> {
        const asset = new Asset(assetType, assetId ?? null, dataFormat);
        // If we have an asset id, we should update, otherwise create to get an id
        const create = assetId === '' || assetId === null || typeof assetId === 'undefined';

        // Use the first store with the appropriate asset type and url function
        const store = this.stores.filter(s =>
            // Only use stores for the incoming asset type
            s.types.indexOf(assetType.name) !== -1 && (
                // Only use stores that have a create function if this is a create request
                // or an update function if this is an update request
                (create && s.create) || s.update
            )
        )[0];

        if (!store) {
            return Promise.reject(new Error('No appropriate stores'));
        }

        const method = create ? 'post' : 'put';
        const urlFunction = create ? store.create : store.update;
        if (!urlFunction) {
            return Promise.reject(new Error('No appropriate stores'));
        }

        let tool = this.assetTool;
        if (assetType.name === 'Project') {
            tool = this.projectTool;
        }

        const reqConfig = ensureRequestConfig(urlFunction(asset));
        if (reqConfig === false) {
            return Promise.reject(new Error('No appropriate stores'));
        }
        const reqBodyConfig: RequestConfig = Object.assign({body: data, method}, reqConfig);
        return tool.send(reqBodyConfig)
            .then(body => {
                // xhr makes it difficult to both send FormData and
                // automatically parse a JSON response. So try to parse
                // everything as JSON.
                if (typeof body === 'string') {
                    try {
                        const parsed: unknown = JSON.parse(body);
                        if (isRecord(parsed)) {
                            return {
                                id: typeof parsed['content-name'] === 'string' ? parsed['content-name'] : assetId,
                                ...parsed
                            };
                        }
                        return parsed;
                    } catch (parseError) {
                        // If it's not parseable, then we can't add the id even
                        // if we want to, so stop here
                        return body;
                    }
                }
                if (isRecord(body)) {
                    return {
                        id: typeof body['content-name'] === 'string' ? body['content-name'] : assetId,
                        ...body
                    };
                }
                return {id: assetId};
            });
    }
}

export default WebHelper;
