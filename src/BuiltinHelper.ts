import md5 from './md5.ts';
import {defaultBitmap, defaultSound, defaultVector} from './builtins/default-assets.ts';

import Asset from './Asset.ts';
import AssetType, {type AssetType as AssetTypeRecord} from './AssetType.ts';
import DataFormat, {type DataFormatValue} from './DataFormat.ts';
import Helper from './Helper.ts';
import type ScratchStorage from './ScratchStorage.ts';

/**
 * A built-in asset record.
 */
export interface BuiltinAssetRecord {
    type: AssetTypeRecord;
    format: DataFormatValue;
    id: string | null;
    data: Uint8Array;
}

/**
 * Decode a base64 data URI into bytes. Uses `atob` (available in browsers and Node.js >= 16)
 * so this also works without a `Buffer` polyfill.
 */
const dataUriToBytes = (dataUri: string): Uint8Array => {
    const base64 = dataUri.slice(dataUri.indexOf(',') + 1);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
};

const DefaultAssets: BuiltinAssetRecord[] = [
    {
        type: AssetType.ImageBitmap,
        format: DataFormat.PNG,
        id: null,
        data: dataUriToBytes(defaultBitmap)
    },
    {
        type: AssetType.Sound,
        format: DataFormat.WAV,
        id: null,
        data: dataUriToBytes(defaultSound)
    },
    {
        type: AssetType.ImageVector,
        format: DataFormat.SVG,
        id: null,
        data: dataUriToBytes(defaultVector)
    }
];

const BuiltinAssets: BuiltinAssetRecord[] = DefaultAssets.concat([]);

class BuiltinHelper extends Helper {
    /**
     * In-memory storage for all built-in assets, mapping asset ID to the actual asset.
     */
    assets: Map<string, BuiltinAssetRecord>;

    constructor (parent: ScratchStorage) {
        super(parent);
        this.assets = new Map();

        BuiltinAssets.forEach(assetRecord => {
            assetRecord.id = this._store(assetRecord.type, assetRecord.format, assetRecord.data, assetRecord.id);
        });
    }

    /**
     * Call `setDefaultAssetId` on the parent `ScratchStorage` instance to register all built-in default assets.
     */
    registerDefaultAssets (): void {
        const numAssets = DefaultAssets.length;
        for (let assetIndex = 0; assetIndex < numAssets; ++assetIndex) {
            const assetRecord = DefaultAssets[assetIndex]!;
            if (assetRecord.id !== null) {
                this.parent.setDefaultAssetId(assetRecord.type, assetRecord.id);
            }
        }
    }

    /**
     * Synchronously fetch a cached asset for a given asset id. Returns null if not found.
     * @param assetId - The id for the asset to fetch.
     * @returns The asset for assetId, if it exists.
     */
    get (assetId: string | null): Asset | null {
        const assetRecord = this.assets.get(String(assetId));
        if (!assetRecord) {
            return null;
        }
        return new Asset(assetRecord.type, assetRecord.id, assetRecord.format, assetRecord.data);
    }

    /**
     * Alias for store (old name of store)
     * @deprecated Use BuiltinHelper.store
     * @param assetType - The type of the asset to cache.
     * @param dataFormat - The dataFormat of the data for the cached asset.
     * @param data - The data for the cached asset.
     * @param id - The id for the cached asset.
     * @returns The calculated id of the cached asset, or the supplied id if the asset is mutable.
     */
    cache (assetType: AssetTypeRecord, dataFormat: DataFormatValue, data: Uint8Array, id?: string | null): string {
        return this.store(assetType, dataFormat, data, id);
    }

    /**
     * Deprecated external API for _store
     * @deprecated Not for external use. Create assets and keep track of them outside of the storage instance.
     * @param assetType - The type of the asset to cache.
     * @param dataFormat - The dataFormat of the data for the cached asset.
     * @param data - The data for the cached asset.
     * @param id - The id for the cached asset.
     * @returns The calculated id of the cached asset, or the supplied id if the asset is mutable.
     */
    store (assetType: AssetTypeRecord, dataFormat: DataFormatValue, data: Uint8Array, id?: string | null): string {
        return this._store(assetType, dataFormat, data, id);
    }

    /**
     * Cache an asset for future lookups by ID.
     * @param assetType - The type of the asset to cache.
     * @param dataFormat - The dataFormat of the data for the cached asset.
     * @param data - The data for the cached asset.
     * @param id - The id for the cached asset.
     * @returns The calculated id of the cached asset, or the supplied id if the asset is mutable.
     */
    _store (
        assetType: AssetTypeRecord,
        dataFormat: DataFormatValue,
        data: Uint8Array,
        id?: string | null
    ): string {
        if (!dataFormat) {
            throw new Error('Data cached without specifying its format');
        }
        let resolvedId: string;
        if (id !== '' && id !== null && typeof id !== 'undefined') {
            resolvedId = id;
            if (this.assets.has(resolvedId) && assetType.immutable) {
                return resolvedId;
            }
        } else if (assetType.immutable) {
            resolvedId = md5(data);
        } else {
            throw new Error('Tried to cache data without an id');
        }
        this.assets.set(resolvedId, {
            type: assetType,
            format: dataFormat,
            id: resolvedId,
            data
        });
        return resolvedId;
    }

    /**
     * Fetch an asset but don't process dependencies.
     * @param assetType - The type of asset to fetch.
     * @param assetId - The ID of the asset to fetch: a project ID, MD5, etc.
     * @return A promise for the contents of the asset.
     */
    override load (assetType: AssetTypeRecord, assetId: string | null): Promise<Asset | null> | null {
        const asset = this.get(assetId);
        if (!asset) {
            // Return null immediately so Storage can quickly move to trying the
            // next helper.
            return null;
        }
        return Promise.resolve(asset);
    }
}

export default BuiltinHelper;
