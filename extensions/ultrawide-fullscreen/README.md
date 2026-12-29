# Ultrawide Fullscreen for YouTube

Browser extension (Chrome, Edge, Firefox) that uses the whole of an ultrawide monitor when a YouTube video is
fullscreen. YouTube sizes every 16:9 video to the screen's height, which leaves empty space at the sides. If the video
also has black bars baked in, you get bars on all four sides.

| Mode | What it does |
|---|---|
| **Smart** (default) | Zooms past baked-in black bars and shows everything else whole. Follows videos that switch shape mid-way. |
| **Fill** | Always fills the screen. On 21:9, an ordinary 16:9 video loses about 26% of its height; choose whether to keep the top, centre or bottom. |
| **Stretch** | Fills the screen without cropping, but distorts the picture. |

Switch it on or off in fullscreen with **U** or the button next to YouTube's fullscreen button. Choose the mode from the
toolbar popup. **Keep size steady** (Smart) stops zooming in a video once it has shown both full-height and letterboxed
shots.

Zooming in is eased over 0.18 s. Smart zooms out instantly, so a full-height shot isn't cropped after a cut. If your system
is set to reduce motion, every change is instant.

It only acts in fullscreen, on screens wider than 1.9:1. YouTube's captions and controls stay where they are.

## Install
**From a release (Chrome, Edge):** download the `-chrome.zip` from the
[releases page](https://github.com/aditya-n-suman/utilities/releases?q=ultrawide-fullscreen&expanded=true) and unzip it into a
folder you'll keep. Open `chrome://extensions` (or `edge://extensions`), turn on Developer mode, choose **Load unpacked** and
pick that folder. To update, replace the files in it and click ↻ on the extension's card.

**From source:**
```bash
cd extensions/ultrawide-fullscreen
npm install
npm run build           # Chrome, Edge: .output/chrome-mv3
npm run build:firefox   # Firefox:      .output/firefox-mv3
```
- **Chrome / Edge:** open `chrome://extensions` (or `edge://extensions`), turn on Developer mode, choose **Load unpacked** and pick `.output/chrome-mv3`.
- **Firefox 142+:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and pick
  `.output/firefox-mv3/manifest.json`. It lasts until Firefox closes.

Reload any open YouTube tabs afterwards.

## Privacy
The extension needs `storage` (for its settings) and access to `www.youtube.com`. Smart mode reads video frames on your
computer to find black bars. It makes no network requests.

## Limits
- Smart needs about 0.4 s to confirm a video's bars the first time. After that, it zooms in a few frames after a cut and zooms out within about one frame.
- A very dark scene with sharp, even black areas at the top and bottom could be mistaken for bars.
- Text or subtitles that are part of the picture can be cropped by Fill.
- Videos embedded on other sites aren't covered.

Development notes: [STATUS.md](STATUS.md).
