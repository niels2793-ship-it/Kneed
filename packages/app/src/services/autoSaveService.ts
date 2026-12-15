// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type IApplication, type IDocument, type IService, Logger } from "@chili3d/core";

export const AUTOSAVE_INTERVAL_MS = 60_000;

/**
 * Saves every open document that changed, once a minute, so a crash or a closed window loses at
 * most a minute of work. A document nobody has touched yet (nothing to undo) is left alone: an
 * empty "Ontwerp 1" should not land among the recent files.
 */
export class AutoSaveService implements IService {
    private app?: IApplication;
    private timer?: ReturnType<typeof setInterval>;
    private readonly saved = new WeakMap<IDocument, string>();

    register(app: IApplication): void {
        this.app = app;
    }

    start(): void {
        this.timer = setInterval(() => void this.saveChanged(), AUTOSAVE_INTERVAL_MS);
    }

    stop(): void {
        if (this.timer !== undefined) clearInterval(this.timer);
        this.timer = undefined;
    }

    /** One pass: saves what changed since the last pass. Waits while a command is half done. */
    async saveChanged(): Promise<void> {
        if (!this.app || this.app.executingCommand !== undefined) return;
        for (const document of this.app.documents) {
            await this.saveIfChanged(document);
        }
    }

    private async saveIfChanged(document: IDocument) {
        let snapshot: string;
        try {
            snapshot = JSON.stringify(document.serialize());
        } catch (error) {
            Logger.warn(`autosave could not read "${document.name}"`, error);
            return;
        }
        const last = this.saved.get(document);
        if (snapshot === last) return;
        if (last === undefined && document.history.undoCount() === 0) {
            this.saved.set(document, snapshot);
            return;
        }
        try {
            await document.save();
            this.saved.set(document, snapshot);
        } catch (error) {
            Logger.warn(`autosave of "${document.name}" failed`, error);
        }
    }
}
