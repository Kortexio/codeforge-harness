/**
 * MCP outbound — expose project wiki + retrieve to external MCP clients (HTTP loopback).
 */
export interface OutboundMcpStatus {
    running: boolean;
    port?: number;
    url?: string;
}
export declare function getOutboundMcpStatus(): OutboundMcpStatus;
/** Prefer `port`, then port+1 … port+9 when EADDRINUSE (multi-instance / parallel IDEs). */
export declare function startOutboundMcp(port?: number): Promise<OutboundMcpStatus>;
export declare function stopOutboundMcp(): Promise<void>;
