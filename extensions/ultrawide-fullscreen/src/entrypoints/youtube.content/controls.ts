// The button in the player bar and the short on-screen label.

const SVG = "http://www.w3.org/2000/svg";
const ICON =
  "M3 5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H3Zm0 2h18v10H3V7Zm4.8 1.8L4.6 12l3.2 3.2 1.4-1.4-.8-.8h7.2l-.8.8 1.4 1.4 3.2-3.2-3.2-3.2-1.4 1.4.8.8H8.4l.8-.8-1.4-1.4Z";

export class Controls {
  private button = document.createElement("button");
  private label = document.createElement("div");
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(onToggle: () => void) {
    this.button.className = "ytp-button uwf-button";
    this.button.type = "button";
    this.button.setAttribute("aria-keyshortcuts", "u");
    const svg = document.createElementNS(SVG, "svg");
    for (const [k, v] of Object.entries({ width: "24", height: "24", viewBox: "0 0 24 24", "aria-hidden": "true" })) {
      svg.setAttribute(k, v);
    }
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", ICON);
    path.setAttribute("fill", "white");
    svg.append(path);
    this.button.append(svg);
    this.button.addEventListener("click", (event) => {
      event.stopPropagation();
      onToggle();
    });

    this.label.className = "uwf-label";
    this.label.setAttribute("role", "status");
  }

  /** Puts the controls into the player if YouTube has (re)built it, and shows the current state. */
  show(player: Element, enabled: boolean): void {
    const fullscreen = player.querySelector(".ytp-right-controls .ytp-fullscreen-button");
    if (fullscreen && this.button.nextElementSibling !== fullscreen) fullscreen.before(this.button);
    if (this.label.parentElement !== player) player.append(this.label);
    const title = `${enabled ? "Turn off" : "Turn on"} ultrawide (u)`;
    this.button.title = title;
    this.button.setAttribute("aria-label", title);
    this.button.setAttribute("aria-pressed", String(enabled));
  }

  hide(): void {
    this.button.remove();
    this.label.remove();
    this.label.classList.remove("uwf-visible");
    clearTimeout(this.timer);
  }

  announce(text: string): void {
    this.label.textContent = text;
    this.label.classList.add("uwf-visible");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.label.classList.remove("uwf-visible"), 1400);
  }
}
