import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface KnownAsset {
    content: ArrayBuffer;
    hash: string;
}

const md5 = (data: Uint8Array): string => crypto.createHash('md5').update(data).digest('hex');

const projects = [
    '117504922'
];
const assets = [
    '66895930177178ea01d9e610917f8acf.png',
    '6e8bd9ae68fdb02b7e1e3df656a75635.svg',
    '7e24c99c1b853e52f8e7f9004416fa34.png',
    '83c36d806dc92327b9e7049a565c6bff.wav',
    'f88bf1935daea28f8ca098462a31dbb0.svg',
    'fe5e3566965f9de793beeffce377d054.jpg'
];

const loadSomething = (filename: string): KnownAsset => {
    const fullPath = path.join(import.meta.dirname, 'assets', filename);
    const bytes = new Uint8Array(fs.readFileSync(fullPath));

    return {
        content: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
        hash: md5(bytes)
    };
};

const loadProject = (id: string): KnownAsset => {
    const filename = `${id}.json`;
    const result = loadSomething(filename);

    // throw if not a valid JSON string
    JSON.parse(new TextDecoder().decode(result.content));

    return result;
};

const loadAsset = (filename: string): KnownAsset => {
    const result = loadSomething(filename);

    const expectedHash = filename.split('.', 1)[0]!;
    if (expectedHash !== result.hash) {
        throw new Error(`Asset has wrong hash: ${filename}`);
    }

    return result;
};

const knownAssets: Record<string, KnownAsset> = Object.assign({},
    projects.reduce<Record<string, KnownAsset>>((bag, id) => {
        bag[id] = loadProject(id);
        return bag;
    }, {}),
    assets.reduce<Record<string, KnownAsset>>((bag, filename) => {
        bag[filename] = loadAsset(filename);
        return bag;
    }, {})
);

export default knownAssets;
