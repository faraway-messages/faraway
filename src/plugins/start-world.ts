import { definePlugin } from "nitro";
import { getWorld } from "workflow/runtime";
import { railwaySetupHint } from "../env.ts";

export default definePlugin(() => {
  if (process.env.VERCEL) return;
  const setupHint = railwaySetupHint();
  if (setupHint) console.error(setupHint);
  void getWorld()
    .then((world) => world.start?.())
    .catch((error: unknown) => console.error("Faraway could not resume saved trips", error));
});
