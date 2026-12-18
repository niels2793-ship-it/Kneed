// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    advancedMode,
    command,
    type IApplication,
    type ICommand,
    PubSub,
    setAdvancedMode,
} from "@chili3d/core";

/** Shows or hides Chili3D's own tabs (Basis, Parametrisch, plug-ins) beside Ontwerpen. */
@command({
    key: "view.advancedMode",
    icon: "icon-more",
})
export class AdvancedModeCommand implements ICommand {
    async execute(_application: IApplication): Promise<void> {
        const on = !advancedMode();
        setAdvancedMode(on);
        PubSub.default.pub("showToast", on ? "toast.advancedMode.on" : "toast.advancedMode.off");
    }
}
