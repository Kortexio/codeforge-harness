/**
 * DeepSeek R1-era sentinel format (ik_llama.cpp #676): `<｜tool▁calls▁begin｜>` wrapping one or
 * more `<｜tool▁call▁begin｜>function<｜tool▁sep｜>NAME\n```json\n{...}\n```<｜tool▁call▁end｜>`,
 * a degraded single call missing the outer wrapper, and a bare `{"tools":[...]}` JSON array.
 * The `<tool_call>` + stray `</think>` variant is handled generically by the registry
 * (strips an orphan `</think>` found between an open `<tool_call>` and its close) before the
 * qwen parser runs, since that shape is plain Qwen/Hermes XML once cleaned.
 *
 * Unlike every other family parser here, this one does NOT run `maskCodeFences` first: the
 * sentinel format's argument payload is itself a genuine ` ```json ``` ` fence (the fence is
 * the envelope, not decorative example code), so masking it would blank out the very JSON this
 * parser needs to read — the same exception noted in `minimaxText.ts`.
 */
import type { GrammarParser } from './types';
export declare const deepseekR1Parser: GrammarParser;
