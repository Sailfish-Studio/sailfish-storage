import type Asset from './Asset.ts';
import type {AssetType} from './AssetType.ts';
import type {DataFormatValue} from './DataFormat.ts';
import type ScratchStorage from './ScratchStorage.ts';

/**
 * Base class for asset load/save helpers.
 */
export default abstract class Helper {
    readonly parent: ScratchStorage;

    constructor (parent: ScratchStorage) {
        this.parent = parent;
    }

    /**
     * Fetch an asset but don't process dependencies.
     * @param assetType - The type of asset to fetch.
     * @param assetId - The ID of the asset to fetch: a project ID, MD5, etc.
     * @param dataFormat - The file format / file extension of the asset to fetch: PNG, JPG, etc.
     * @return A promise for the contents of the asset.
     */
    load (
        assetType: AssetType,
        assetId: string | null,
        dataFormat?: DataFormatValue
    ): Promise<Asset | null> | null {
        return Promise.reject(
            new Error(`No asset of type ${assetType.name} for ID ${assetId} with format ${dataFormat}`)
        );
    }
}
