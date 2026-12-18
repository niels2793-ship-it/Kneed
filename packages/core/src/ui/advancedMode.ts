// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

const ADVANCED_KEY = "kneed.advancedMode";

type Listener = (on: boolean) => void;
const listeners = new Set<Listener>();

/** Kneed's advanced mode shows Chili3D's own tabs (Basis, Parametrisch, plug-ins) beside Ontwerpen. */
export function advancedMode(): boolean {
    return globalThis.localStorage?.getItem(ADVANCED_KEY) === "1";
}

export function setAdvancedMode(on: boolean): void {
    globalThis.localStorage?.setItem(ADVANCED_KEY, on ? "1" : "0");
    for (const listener of [...listeners]) listener(on);
}

/** Calls `listener` on every change; returns the function that stops it. */
export function onAdvancedModeChanged(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
