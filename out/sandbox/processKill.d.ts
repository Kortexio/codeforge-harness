/**
 * Terminate a spawned process and its children (Windows job tree via taskkill).
 */
import type { ChildProcess } from 'child_process';
export declare function killProcessTree(child: ChildProcess): void;
