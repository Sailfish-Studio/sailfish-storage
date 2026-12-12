import {afterEach, expect, test, vi} from 'vitest';
import crypto from 'node:crypto';

import ScratchStorage from '../../src/index.ts';
import type {AssetType as AssetTypeRecord} from '../../src/AssetType.ts';
import type {DataFormatValue} from '../../src/DataFormat.ts';
import {mockFetch} from '../fixtures/mock-fetch.ts';

const md5 = (data: Uint8Array): string => crypto.createHash('md5').update(data).digest('hex');

afterEach(() => {
    vi.unstubAllGlobals();
});

interface AssetTestInfo {
    type: AssetTypeRecord;
    id: string;
    md5: string;
    ext?: DataFormatValue;
}

test('constructor', () => {
    vi.stubGlobal('fetch', mockFetch);
    const storage = new ScratchStorage();
    expect(storage).toBeInstanceOf(ScratchStorage);
});

/**
 * @returns an array of asset info objects.
 */
const getTestAssets = (storage: ScratchStorage): AssetTestInfo[] => [
    // Project
    {
        type: storage.AssetType.Project,
        id: '117504922',
        md5: '1225460702e149727de28bff4cfd9e23'
    },
    // SVG without explicit extension
    {
        type: storage.AssetType.ImageVector,
        id: 'f88bf1935daea28f8ca098462a31dbb0', // cat1-a
        md5: 'f88bf1935daea28f8ca098462a31dbb0'
    },
    // SVG with explicit extension
    {
        type: storage.AssetType.ImageVector,
        id: '6e8bd9ae68fdb02b7e1e3df656a75635', // cat1-b
        md5: '6e8bd9ae68fdb02b7e1e3df656a75635',
        ext: storage.DataFormat.SVG
    },
    // PNG without explicit extension
    {
        type: storage.AssetType.ImageBitmap,
        id: '7e24c99c1b853e52f8e7f9004416fa34', // squirrel
        md5: '7e24c99c1b853e52f8e7f9004416fa34'
    },
    // PNG with explicit extension
    {
        type: storage.AssetType.ImageBitmap,
        id: '66895930177178ea01d9e610917f8acf', // bus
        md5: '66895930177178ea01d9e610917f8acf',
        ext: storage.DataFormat.PNG
    },
    // JPG with explicit extension
    {
        type: storage.AssetType.ImageBitmap,
        id: 'fe5e3566965f9de793beeffce377d054', // building at MIT
        md5: 'fe5e3566965f9de793beeffce377d054',
        ext: storage.DataFormat.JPG
    },
    // WAV without explicit extension
    {
        type: storage.AssetType.Sound,
        id: '83c36d806dc92327b9e7049a565c6bff', // meow
        md5: '83c36d806dc92327b9e7049a565c6bff' // wat
    }
];

const addWebStores = (storage: ScratchStorage): void => {
    // these `asset => ...` callbacks generate values specifically for the cross-fetch mock
    // in the real world they would generate proper URIs
    storage.addWebStore(
        [storage.AssetType.Project],
        asset => asset.assetId!,
        undefined, undefined);
    storage.addWebStore(
        [storage.AssetType.ImageVector, storage.AssetType.ImageBitmap, storage.AssetType.Sound],
        asset => `${asset.assetId!}.${asset.dataFormat}`,
        undefined, undefined
    );
};

test('addWebStore', () => {
    vi.stubGlobal('fetch', mockFetch);
    const storage = new ScratchStorage();
    addWebStores(storage);
    expect(storage.webHelper.stores.length).toBe(2);
});

test('load', async () => {
    vi.stubGlobal('fetch', mockFetch);
    const storage = new ScratchStorage();
    addWebStores(storage);
    const testAssets = getTestAssets(storage);
    const assetChecks = testAssets.map(async assetInfo => {
        let asset;
        try {
            asset = await storage.load(assetInfo.type, assetInfo.id, assetInfo.ext);
        } catch (caught) {
            let errors: unknown[] = Array.isArray(caught) ? caught : [caught];
            errors = errors.flat();
            if (errors.length === 1) {
                // If we just have one, it'll display well as-is. Don't bother wrapping it.
                const only = errors[0];
                if (only instanceof Error) {
                    throw only;
                }
                // storage.load can throw a status like 403 or 500 which isn't an Error.
                // That can look confusing in test output, so wrap it in an Error that will display well.
                throw new Error(
                    `failed to load ${assetInfo.type.name} asset with id=${assetInfo.id} (e=${String(only)})`
                );
            }
            if (errors.length > 1) {
                // AggregateError doesn't display very well on its own
                const aggregate = new AggregateError(
                    errors,
                    `failed to load ${assetInfo.type.name} asset with id=${assetInfo.id}`
                );
                console.error(aggregate);
                throw aggregate;
            }
            throw caught;
        }

        expect(asset).not.toBeNull();
        expect(asset).toBeInstanceOf(storage.Asset);
        expect(asset!.assetId).toBe(assetInfo.id);
        expect(asset!.assetType).toBe(assetInfo.type);
        expect(asset!.data!.length).toBeGreaterThan(0);

        // Web assets should come back as clean
        expect(asset!.clean).toBe(true);

        if (assetInfo.md5) {
            expect(md5(asset!.data!)).toBe(assetInfo.md5);
        }
    });

    await Promise.all(assetChecks);
});
