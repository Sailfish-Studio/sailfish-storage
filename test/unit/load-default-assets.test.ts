import {expect, test} from 'vitest';
import crypto from 'node:crypto';

import ScratchStorage from '../../src/index.ts';
import type {AssetType as AssetTypeRecord} from '../../src/AssetType.ts';

const md5 = (data: Uint8Array): string => crypto.createHash('md5').update(data).digest('hex');

// Hash and file size of each default asset
const knownSizes: Record<string, number> = {
    '8e768a5a5a01891b05c01c9ca15eb6aa': 255,
    'b586745b98e94d7574f7f7b48d831e20': 46,
    'e5cb3b2aa4e1a9b4c735c3415e507e66': 925
};

const getDefaultAssetTypes = (storage: ScratchStorage): AssetTypeRecord[] => [
    storage.AssetType.ImageBitmap,
    storage.AssetType.ImageVector,
    storage.AssetType.Sound
];

test('constructor', () => {
    const storage = new ScratchStorage();
    expect(storage).toBeInstanceOf(ScratchStorage);
});

test('getDefaultAssetId', () => {
    const storage = new ScratchStorage();
    const defaultAssetTypes = getDefaultAssetTypes(storage);
    const defaultIds = defaultAssetTypes.map(assetType => [assetType.name, storage.getDefaultAssetId(assetType)] as const);
    for (const [, id] of defaultIds) {
        expect(typeof id).toBe('string');
    }
});

test('load', async () => {
    const storage = new ScratchStorage();
    const defaultAssetTypes = getDefaultAssetTypes(storage);
    const defaultIds = defaultAssetTypes.map(assetType => [assetType, storage.getDefaultAssetId(assetType)] as const);

    const promises = defaultIds.map(async ([assetType, id]) => {
        expect(typeof id).toBe('string');
        const assetId = id!;
        const promise = storage.load(assetType, assetId);
        expect(promise).toBeInstanceOf(Promise);

        const asset = await promise;
        expect(asset).not.toBeNull();
        expect(asset).toBeInstanceOf(storage.Asset);
        expect(asset!.assetId).toBe(assetId);
        expect(asset!.assetType).toBe(assetType);
        expect(asset!.data!.length).toBeGreaterThan(0);
        expect(asset!.data!.length).toBe(knownSizes[assetId]);
        expect(md5(asset!.data!)).toBe(assetId);
    });

    await Promise.all(promises);
});
