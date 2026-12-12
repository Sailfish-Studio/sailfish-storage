import md5 from './md5.ts';
import type {AssetType} from './AssetType.ts';
import type {DataFormatValue} from './DataFormat.ts';
import base64js from 'base64-js';

/**
 * The maximum length of a chunk before encoding it into base64.
 *
 * 32766 is a multiple of 3 so btoa does not need to use padding characters
 * except for the final chunk where that is fine. 32766 is also close to
 * 32768 so it is close to a size an memory allocator would prefer.
 */
const BTOA_CHUNK_MAX_LENGTH = 32766;

/**
 * An array cache of bytes to characters.
 */
let fromCharCode: string[] | null = null;

const memoizedStrings = new Map<string, string>();
const assetIdCounts = new Map<string, number>();

const memoizedToString = (assetId: string, data: Uint8Array): string => {
    const existing = memoizedStrings.get(assetId);
    if (existing !== undefined) {
        return existing;
    }

    let encoded: string;
    if (typeof btoa === 'undefined') {
        // Use a library that does not need btoa to run.
        encoded = base64js.fromByteArray(data);
    } else {
        // Native btoa is faster than javascript translation. Use js to
        // create a "binary" string and btoa to encode it.
        if (fromCharCode === null) {
            // Cache the first 256 characters for input byte values.
            fromCharCode = new Array<string>(256);
            for (let i = 0; i < 256; i++) {
                fromCharCode[i] = String.fromCharCode(i);
            }
        }

        const {length} = data;
        let s = '';
        // Iterate over chunks of the binary data.
        for (let i = 0, e = 0; i < length; i = e) {
            // Create small chunks to cause more small allocations and
            // less large allocations.
            e = Math.min(e + BTOA_CHUNK_MAX_LENGTH, length);
            let s_ = '';
            for (let j = i; j < e; j += 1) {
                s_ += fromCharCode[data[j]!]!;
            }
            // Encode the latest chunk so the we create one big output
            // string instead of creating a big input string and then
            // one big output string.
            s += btoa(s_);
        }
        encoded = s;
    }

    memoizedStrings.set(assetId, encoded);
    return encoded;
};

const finalizationRegistry = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry<string>((assetId: string) => {
    const count = assetIdCounts.get(assetId);
    if (count === undefined) {
        return;
    }
    if (count === 1) {
        // This was the last reference
        assetIdCounts.delete(assetId);
        memoizedStrings.delete(assetId);
    } else {
        assetIdCounts.set(assetId, count - 1);
    }
}) : null;

const addFinalizationReference = finalizationRegistry ? (asset: Asset): void => {
    const assetId = String(asset.assetId);
    const count = assetIdCounts.get(assetId) ?? 0;
    assetIdCounts.set(assetId, count + 1);
    finalizationRegistry.register(asset, assetId);
} : (): void => {
    // FinalizationRegistry is not available in this environment.
};

/**
 * An asset is a piece of binary data with a type, an id, and a data format.
 */
class Asset {
    assetType: AssetType;
    assetId: string | null;
    dataFormat: DataFormatValue;
    data: Uint8Array | null;
    clean: boolean;
    dependencies: Asset[];

    /**
     * Construct an Asset.
     * @param assetType - The type of this asset (sound, image, etc.)
     * @param assetId - The ID of this asset.
     * @param dataFormat - The format of the data (WAV, PNG, etc.); required iff `data` is present.
     * @param data - The in-memory data for this asset; optional.
     * @param generateId - Whether to create id from an md5 hash of data
     */
    constructor (
        assetType: AssetType,
        assetId: string | null,
        dataFormat?: DataFormatValue,
        data?: Uint8Array | null,
        generateId?: boolean
    ) {
        this.assetType = assetType;
        this.assetId = assetId;
        this.dataFormat = dataFormat ?? assetType.runtimeFormat;
        this.data = data ?? null;
        this.clean = true;

        this.setData(data, this.dataFormat, generateId);

        this.dependencies = [];

        addFinalizationReference(this);
    }

    setData (data: Uint8Array | null | undefined, dataFormat: DataFormatValue, generateId?: boolean): void {
        if (data && !dataFormat) {
            throw new Error('Data provided without specifying its format');
        }

        this.dataFormat = dataFormat;
        this.data = data ?? null;

        if (generateId) {
            if (!data) {
                throw new Error('Cannot generate an id without data');
            }
            this.assetId = md5(data);
        }

        // Mark as clean only if set is being called without generateId
        // If a new id is being generated, mark this asset as not clean
        this.clean = !generateId;
    }

    /**
     * @returns This asset's data, decoded as text.
     */
    decodeText (): string {
        const decoder = new TextDecoder();
        return decoder.decode(this.data ?? undefined);
    }

    /**
     * Same as `setData` but encodes text first.
     * @param data - the text data to encode and store.
     * @param dataFormat - the format of the data (DataFormat.SVG for example).
     * @param generateId - after setting data, set the id to an md5 of the data?
     */
    encodeTextData (data: string, dataFormat: DataFormatValue, generateId?: boolean): void {
        const encoder = new TextEncoder();
        this.setData(encoder.encode(data), dataFormat, generateId);
    }

    /**
     * @param contentType - Optionally override the content type to be included in the data URI.
     * @returns A data URI representing the asset's data.
     */
    encodeDataURI (contentType?: string): string {
        const resolvedContentType = contentType || this.assetType.contentType;
        return `data:${resolvedContentType};base64,${memoizedToString(String(this.assetId), this.data ?? new Uint8Array(0))}`;
    }
}

export default Asset;
