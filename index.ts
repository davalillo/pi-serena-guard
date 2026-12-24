// pi-serena-guard — Pi extension entry point.
//
// Makes Serena the path for operations on code its language servers serve;
// docs/operation-routing.md is the routing matrix this extension implements.

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

import registerPiSerena from "./src/index.ts";

export default function piSerena(pi: ExtensionAPI): void {
  registerPiSerena(pi);
}
