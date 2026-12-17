// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { command, type IApplication, type ICommand } from "@chili3d/core";
import { announceHistoryStep } from "./historyLabel";

@command({
    key: "edit.redo",
    icon: "icon-redo",
})
export class Redo implements ICommand {
    async execute(app: IApplication): Promise<void> {
        const document = app.activeView?.document;
        const record = document?.history.redoTop();
        document?.history.redo();
        announceHistoryStep("redone", record);
        document?.visual.update();
    }
}
