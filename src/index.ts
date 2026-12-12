import ScratchStorage from './ScratchStorage.ts';

/**
 * Export for use with NPM & Node.js.
 */
export default ScratchStorage;

export {default as Asset} from './Asset.ts';
export {default as AssetType} from './AssetType.ts';
export {default as DataFormat} from './DataFormat.ts';
export {default as Helper} from './Helper.ts';
export {default as BuiltinHelper} from './BuiltinHelper.ts';
export {default as WebHelper} from './WebHelper.ts';
export {default as FetchTool} from './FetchTool.ts';
export {default as FetchWorkerTool} from './FetchWorkerTool.ts';
export {default as ProxyTool} from './ProxyTool.ts';
export {default as scratchFetchModule} from './scratchFetch.ts';
export {default as md5} from './md5.ts';
export type {AssetType as AssetTypeRecord} from './AssetType.ts';
export type {DataFormatValue} from './DataFormat.ts';
export type {RequestConfig, SendRequestConfig} from './FetchTool.ts';
export type {UrlFunction, StoreRecord} from './WebHelper.ts';
export type {Md5Input} from './md5.ts';
