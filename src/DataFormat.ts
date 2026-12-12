/**
 * Enumeration of the supported data formats.
 *
 * @why `as const` 让 `DataFormat.PNG` 的类型收窄成 `'png'`，同时保留运行时对象，
 * 与旧版 `storage.DataFormat.PNG` 的访问方式完全一致。
 */
const DataFormat = {
    JPG: 'jpg',
    JSON: 'json',
    MP3: 'mp3',
    PNG: 'png',
    SB2: 'sb2',
    SB3: 'sb3',
    SVG: 'svg',
    WAV: 'wav',
    TTF: 'ttf',
    OTF: 'otf',
    WOFF: 'woff',
    WOFF2: 'woff2'
} as const;

export type DataFormatValue = (typeof DataFormat)[keyof typeof DataFormat];

export default DataFormat;
