/**
 * Edit Jupyter .ipynb cells (EditNotebook parity).
 */
export declare function editNotebook(opts: {
    workspaceRoot?: string;
    path: string;
    cellIndex: number;
    newSource: string;
    cellLanguage?: string;
    isNewCell?: boolean;
}): Promise<string>;
