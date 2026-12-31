import { loadSettings, normalise, saveSettings, watchSettings, type Settings } from "../../platform/settings";

const form = document.querySelector<HTMLFormElement>("#form")!;
const byId = (id: string) => document.getElementById(id)!;
const checkbox = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const radios = (name: string) => form.elements.namedItem(name) as RadioNodeList;

function render(settings: Settings) {
  checkbox("enabled").checked = settings.enabled;
  checkbox("steady").checked = settings.steady;
  radios("mode").value = settings.mode;
  radios("position").value = settings.position;
  (byId("modes") as HTMLFieldSetElement).disabled = !settings.enabled;
  // Each mode shows only the option that affects it.
  byId("steady").hidden = !settings.enabled || settings.mode !== "smart";
  byId("position").hidden = !settings.enabled || settings.mode !== "fill";
}

form.addEventListener("change", () => {
  const settings = normalise({
    enabled: checkbox("enabled").checked,
    steady: checkbox("steady").checked,
    mode: radios("mode").value,
    position: radios("position").value,
  });
  render(settings);
  void saveSettings(settings);
});
form.addEventListener("submit", (event) => event.preventDefault());

watchSettings(render);
render(await loadSettings());
