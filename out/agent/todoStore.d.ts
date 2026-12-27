/**
 * Multi-step checklist for the agent (TodoWrite parity).
 */
export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
export interface AgentTodo {
    id: string;
    content: string;
    status: TodoStatus;
}
export declare function getTodos(sessionId?: string | null): AgentTodo[];
export declare function formatTodos(sessionId?: string | null): string;
/**
 * Merge/replace todos. When `merge` is false, replaces the whole list.
 */
export declare function writeTodos(sessionId: string | null | undefined, todos: Array<{
    id?: string;
    content: string;
    status?: TodoStatus;
}>, opts?: {
    merge?: boolean;
}): AgentTodo[];
