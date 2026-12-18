// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IDocument } from "../document";
import { formatThreadMemory, parseThreadMemory, type ThreadChoice, type ThreadMemory } from "./threadSpec";

/** Where the pitches used anywhere are kept between sessions. */
export const THREAD_MEMORY_KEY = "kneed.threadMemory";
/** The project's own remembered pitches, on the document's root folder. */
export const PROJECT_THREAD_KEY = "kneed.threadMemory";

export function readEverywhereThreads(): ThreadMemory {
    try {
        return parseThreadMemory(globalThis.localStorage?.getItem(THREAD_MEMORY_KEY) ?? undefined);
    } catch {
        return {};
    }
}

export function projectThreadMemory(document: IDocument): ThreadMemory {
    return parseThreadMemory(document.modelManager.rootNode.userData.get<string>(PROJECT_THREAD_KEY));
}

/**
 * Remembers the choice for its size, in the project (inside the caller's transaction, so it
 * saves with the document) and for every later project.
 */
export function rememberThread(document: IDocument, choice: ThreadChoice) {
    const entry = { pitch: choice.pitch, clearance: choice.clearance };
    const project = { ...projectThreadMemory(document), [choice.metric.size]: entry };
    const root = document.modelManager.rootNode;
    root.userData = root.userData.with(PROJECT_THREAD_KEY, formatThreadMemory(project));
    try {
        const everywhere = { ...readEverywhereThreads(), [choice.metric.size]: entry };
        globalThis.localStorage?.setItem(THREAD_MEMORY_KEY, formatThreadMemory(everywhere));
    } catch {
        // private mode: the project still remembers
    }
}
