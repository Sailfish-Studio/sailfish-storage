# @sailfish/storage

Load and store project and asset files for Scratch 3.0. This is the storage layer used by
`@sailfish/gui` and `@sailfish/vm`.

The package is published as TypeScript source: `main`, `module`, `types` and `exports.import`
all point at `src/index.ts`. Node.js (>= 22, with native type stripping) and every modern
bundler can consume it directly; there is no build step.

## Installation

```bash
bun add @sailfish/storage
# or: npm install @sailfish/storage
```

## Storage API quick start

Once you have an instance, register the web sources that assets should be loaded from. Each
source needs a function that computes a URL for an asset:

```ts
import ScratchStorage from '@sailfish/storage';

const storage = new ScratchStorage();
const {AssetType} = storage;

storage.addWebStore(
    [AssetType.ImageVector, AssetType.ImageBitmap, AssetType.Sound],
    asset => `https://assets.example.com/path/to/assets/${asset.assetId}.${asset.dataFormat}/get/`
);
```

Then load assets by type and id:

```ts
const soundAsset = await storage.load(AssetType.Sound, soundId);
// soundAsset.data holds the bytes; soundAsset.dataFormat holds the file extension
```

To use it with `@sailfish/vm`, attach the storage instance to the VM:

```ts
vm.attachStorage(storage);
```

## Related APIs

- `storage.Asset` – construct an asset from a type, id, format and bytes.
- `storage.AssetType` – the supported asset types (image, sound, project, sprite, font).
- `storage.DataFormat` – the supported data formats (PNG, SVG, WAV, JSON, ...).
- `storage.addHelper(helper, priority)` – register a custom synchronous/async asset helper.
- `storage.scratchFetch.setMetadata(name, value)` – add metadata headers to scratch requests.
- `storage.md5(data)` – compute the MD5 digest of a string, array buffer or buffer view.

## Development

```bash
bun install
bun run typecheck
bun run test          # vitest
bun run test:watch
```
