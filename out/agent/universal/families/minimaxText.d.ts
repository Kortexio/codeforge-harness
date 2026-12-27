/**
 * MiniMax-Text-01 emits the call itself inside a fenced ```typescript block:
 * ` ```typescript\nfunctions.search({"query": "..."})\n``` `. Unlike every other family
 * parser, this one deliberately targets fence content instead of ignoring it — the fence here
 * is the tool-call envelope, not prose example code — so it does not use `maskCodeFences`.
 */
import type { GrammarParser } from './types';
export declare const minimaxTextParser: GrammarParser;
