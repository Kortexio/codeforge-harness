import * as http from 'http';
export interface HarnessServerOptions {
    host?: string;
    port?: number;
}
export declare function createHarnessServer(opts?: HarnessServerOptions): http.Server;
export declare function listenHarnessServer(opts?: HarnessServerOptions): Promise<http.Server>;
