import FetchWorkerTool from './FetchWorkerTool.ts';
import FetchTool, {type RequestConfig} from './FetchTool.ts';

/**
 * Constant values that filter the set of tools in a ProxyTool instance.
 */
export type ToolFilter = 'all' | 'ready';

/**
 * Get and send assets with other tools in sequence.
 */
class ProxyTool {
    /**
     * Constant values that filter the set of tools in a ProxyTool instance.
     */
    static readonly TOOL_FILTER = {
        /**
         * Use all tools.
         */
        ALL: 'all',
        /**
         * Use tools that are ready right now.
         */
        READY: 'ready'
    } as const;

    /**
     * Sequence of tools to proxy.
     */
    tools: Array<FetchWorkerTool | FetchTool>;

    constructor (filter: ToolFilter = ProxyTool.TOOL_FILTER.ALL) {
        let tools: Array<FetchWorkerTool | FetchTool>;
        if (filter === ProxyTool.TOOL_FILTER.READY) {
            tools = [new FetchTool()];
        } else {
            tools = [new FetchWorkerTool(), new FetchTool()];
        }
        this.tools = tools;
    }

    /**
     * Is get supported? false if all proxied tool return false.
     * @returns Is get supported?
     */
    get isGetSupported (): boolean {
        return this.tools.some(tool => tool.isGetSupported);
    }

    /**
     * Request data from with one of the proxied tools.
     * @param reqConfig - Request configuration for data to get.
     * @returns Resolve to the data from the server.
     */
    get (reqConfig: RequestConfig): Promise<Uint8Array | null> {
        let toolIndex = 0;
        const nextTool = (error?: unknown): Promise<Uint8Array | null> => {
            const tool = this.tools[toolIndex++];
            if (!tool) {
                throw error instanceof Error || typeof error === 'number' ?
                    error :
                    new Error('No tool can fetch this request');
            }
            if (!tool.isGetSupported) {
                return nextTool(error);
            }
            return tool.get(reqConfig).catch(nextTool);
        };
        return nextTool();
    }

    /**
     * Is sending supported? false if all proxied tool return false.
     * @returns Is sending supported?
     */
    get isSendSupported (): boolean {
        return this.tools.some(tool => tool.isSendSupported);
    }

    /**
     * Send data to a server with one of the proxied tools.
     * @param reqConfig - Request configuration for data to send.
     * @returns Server returned metadata.
     */
    send (reqConfig: RequestConfig): Promise<unknown> {
        let toolIndex = 0;
        const nextTool = (error?: unknown): Promise<unknown> => {
            const tool = this.tools[toolIndex++];
            if (!tool) {
                throw error instanceof Error || typeof error === 'number' ?
                    error :
                    new Error('No tool can send this request');
            }
            if (!tool.isSendSupported) {
                return nextTool(error);
            }
            return tool.send(reqConfig).catch(nextTool);
        };
        return nextTool();
    }
}

export default ProxyTool;
