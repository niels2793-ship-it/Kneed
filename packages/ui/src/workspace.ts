// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// Kneed's two workspaces, as Bambu Studio and Creality Print split theirs: Ontwerpen (the design
// tools) and Printen (the model on the bed with the print settings beside it).

export type Workspace = "design" | "print";

type Listener = (workspace: Workspace) => void;

let current: Workspace = "design";
const listeners = new Set<Listener>();

export function currentWorkspace(): Workspace {
    return current;
}

export function setWorkspace(workspace: Workspace): void {
    if (workspace === current) return;
    current = workspace;
    for (const listener of [...listeners]) listener(workspace);
}

/** Calls `listener` on every change; returns the function that stops it. */
export function onWorkspaceChanged(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
