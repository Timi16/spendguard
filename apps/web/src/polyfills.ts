// Some wallet and Stellar libraries expect Node's Buffer in the browser.
// Imported by the modules that load them, so the landing page doesn't pay for it.
import { Buffer } from "buffer";

const g = globalThis as unknown as { Buffer?: typeof Buffer };
g.Buffer ??= Buffer;
