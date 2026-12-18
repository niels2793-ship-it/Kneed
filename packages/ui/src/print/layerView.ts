// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// The layer preview takes the place of the model in the Printen workspace, as the Preview tab
// does in other slicers: the print panel hands it over, the editor shows it over the viewport.

type Listener = (preview: HTMLElement | undefined) => void;

let shown: HTMLElement | undefined;
const listeners = new Set<Listener>();

export function layerView(): HTMLElement | undefined {
    return shown;
}

/** Shows `preview` over the model, or the model again with `undefined`. */
export function showLayerView(preview: HTMLElement | undefined): void {
    if (preview === shown) return;
    shown = preview;
    for (const listener of [...listeners]) listener(preview);
}

/** Calls `listener` on every change; returns the function that stops it. */
export function onLayerView(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
