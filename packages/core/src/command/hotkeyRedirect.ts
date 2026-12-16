// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { CommandKeys } from "./commandKeys";

/** Turns the command a key is bound to into the one that fits the current mode, or leaves it. */
export type HotkeyRedirect = (command: CommandKeys) => CommandKeys | undefined;

const redirects: HotkeyRedirect[] = [];

/**
 * Lets a mode reuse the plain keys: inside a sketch, L/R/C draw sketch lines, rectangles and
 * circles instead of the loose 3D ones the same keys make elsewhere. Returns the undo.
 */
export function addHotkeyRedirect(redirect: HotkeyRedirect): () => void {
    redirects.push(redirect);
    return () => {
        const index = redirects.indexOf(redirect);
        if (index >= 0) redirects.splice(index, 1);
    };
}

/** The command a pressed key should run right now. */
export function redirectHotkey(command: CommandKeys): CommandKeys {
    for (const redirect of redirects) {
        const to = redirect(command);
        if (to !== undefined) return to;
    }
    return command;
}
