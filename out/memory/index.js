"use strict";
/**
 * Memory engine facade — session wiki + project wiki + temporal facts.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMemoryScopeRegistry = exports.tryGetMemoryProvider = exports.setMemoryProvider = exports.getMemoryProvider = exports.registerNativeMemoryScopes = exports.NativeWikiMemoryProvider = exports.recordLesson = exports.lessonsForCommand = exports.lessonDecayScore = exports.isShellNoiseFailure = exports.formatLessonsForPrompt = exports.learnFromShellSuccess = exports.learnFromShellFailure = exports.getExtendedLessons = exports.ensureProjectWiki = exports.initProjectWiki = exports.getProjectWikiStore = exports.ProjectWikiStore = exports.emptySessionWiki = exports.getSessionWikiStore = exports.SessionWikiStore = void 0;
var sessionWiki_1 = require("./sessionWiki");
Object.defineProperty(exports, "SessionWikiStore", { enumerable: true, get: function () { return sessionWiki_1.SessionWikiStore; } });
Object.defineProperty(exports, "getSessionWikiStore", { enumerable: true, get: function () { return sessionWiki_1.getSessionWikiStore; } });
Object.defineProperty(exports, "emptySessionWiki", { enumerable: true, get: function () { return sessionWiki_1.emptySessionWiki; } });
var projectWiki_1 = require("./projectWiki");
Object.defineProperty(exports, "ProjectWikiStore", { enumerable: true, get: function () { return projectWiki_1.ProjectWikiStore; } });
Object.defineProperty(exports, "getProjectWikiStore", { enumerable: true, get: function () { return projectWiki_1.getProjectWikiStore; } });
Object.defineProperty(exports, "initProjectWiki", { enumerable: true, get: function () { return projectWiki_1.initProjectWiki; } });
Object.defineProperty(exports, "ensureProjectWiki", { enumerable: true, get: function () { return projectWiki_1.ensureProjectWiki; } });
var extendedMemory_1 = require("./extendedMemory");
Object.defineProperty(exports, "getExtendedLessons", { enumerable: true, get: function () { return extendedMemory_1.getExtendedLessons; } });
Object.defineProperty(exports, "learnFromShellFailure", { enumerable: true, get: function () { return extendedMemory_1.learnFromShellFailure; } });
Object.defineProperty(exports, "learnFromShellSuccess", { enumerable: true, get: function () { return extendedMemory_1.learnFromShellSuccess; } });
Object.defineProperty(exports, "formatLessonsForPrompt", { enumerable: true, get: function () { return extendedMemory_1.formatLessonsForPrompt; } });
Object.defineProperty(exports, "isShellNoiseFailure", { enumerable: true, get: function () { return extendedMemory_1.isShellNoiseFailure; } });
Object.defineProperty(exports, "lessonDecayScore", { enumerable: true, get: function () { return extendedMemory_1.lessonDecayScore; } });
Object.defineProperty(exports, "lessonsForCommand", { enumerable: true, get: function () { return extendedMemory_1.lessonsForCommand; } });
Object.defineProperty(exports, "recordLesson", { enumerable: true, get: function () { return extendedMemory_1.recordLesson; } });
var nativeProvider_1 = require("./nativeProvider");
Object.defineProperty(exports, "NativeWikiMemoryProvider", { enumerable: true, get: function () { return nativeProvider_1.NativeWikiMemoryProvider; } });
Object.defineProperty(exports, "registerNativeMemoryScopes", { enumerable: true, get: function () { return nativeProvider_1.registerNativeMemoryScopes; } });
var scopes_1 = require("./scopes");
Object.defineProperty(exports, "getMemoryProvider", { enumerable: true, get: function () { return scopes_1.getMemoryProvider; } });
Object.defineProperty(exports, "setMemoryProvider", { enumerable: true, get: function () { return scopes_1.setMemoryProvider; } });
Object.defineProperty(exports, "tryGetMemoryProvider", { enumerable: true, get: function () { return scopes_1.tryGetMemoryProvider; } });
Object.defineProperty(exports, "getMemoryScopeRegistry", { enumerable: true, get: function () { return scopes_1.getMemoryScopeRegistry; } });
//# sourceMappingURL=index.js.map