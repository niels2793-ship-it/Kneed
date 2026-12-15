// Part of the Kneed project, under the AGPL-3.0 License.

import { command, type IApplication, type ICommand, PubSub } from "@chili3d/core";

@command({
    key: "print.toggle",
    icon: "icon-print",
})
export class TogglePrintCommand implements ICommand {
    async execute(_application: IApplication): Promise<void> {
        PubSub.default.pub("togglePrintPanel");
    }
}
