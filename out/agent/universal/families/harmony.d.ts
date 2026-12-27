/**
 * gpt-oss Harmony format leaked as plain text on OpenAI-compatible endpoints (Ollama and
 * similar): `to=functions.NAME ... <|message|>{...}<|call|>`, or the bare `to=functions.NAME
 * {...}` fragment when the channel tokens were stripped by the server.
 */
import type { GrammarParser } from './types';
export declare const harmonyParser: GrammarParser;
