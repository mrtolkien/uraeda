import { homedir } from "node:os";
import { join } from "node:path";

/** The folder of the Paseo that runs the plugin. */
export const paseoHome = () => process.env.PASEO_HOME || join(homedir(), ".paseo");
