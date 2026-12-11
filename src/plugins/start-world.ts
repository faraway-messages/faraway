import { definePlugin } from "nitro";
import { getWorld } from "workflow/runtime";

export default definePlugin(() => {
  if (process.env.VERCEL) return;
  void getWorld()
    .then((world) => world.start?.())
    .catch((error: unknown) => console.error("Faraway could not resume saved trips", error));
});
