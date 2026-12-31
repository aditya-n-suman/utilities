import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  manifest: ({ browser }) => ({
    name: "Ultrawide Fullscreen for YouTube",
    description: "Fill your ultrawide monitor in YouTube fullscreen. Removes built-in black bars without cropping ordinary videos.",
    permissions: ["storage"],
    icons: { 16: "icons/16.png", 32: "icons/32.png", 48: "icons/48.png", 128: "icons/128.png" },
    action: { default_title: "Ultrawide Fullscreen" },
    ...(browser === "firefox"
      ? {
          browser_specific_settings: {
            gecko: {
              id: "ultrawide-fullscreen@utilities.aditya-n-suman",
              strict_min_version: "142.0",
              data_collection_permissions: { required: ["none"] },
            },
          },
        }
      : {}),
  }),
});
