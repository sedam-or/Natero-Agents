# Preview Studio

Look at the pages, images and videos your agents made, and send your remarks to the agent that made them. Open **Hub → Preview Studio**.

![A page made by agents, shown in Preview Studio](../assets/natero-v230-preview.webp)

## Capabilities by Media Type

### 1. Photos & Vector Graphics (`.png`, `.jpg`, `.webp`, `.svg`, `.avif`)

- **Zoom & Pan:** Smooth `25%–400%` magnification plus `1:1` reset.
- **Transparency Checker:** Toggle **Checkerboard**, **Light Paper**, or **Obsidian** backdrops to verify alpha channels and edge crispness.
- **Before / After Split-Compare:** Automatically fetches the previous committed version from `git HEAD` and overlays an interactive split slider.
- **Safe SVG Inspection:** Automatically detects and neutralizes `<script>`, `javascript:`, `on*=` handlers, `<foreignObject>`, and `<iframe>` before rendering, with a 1-click **SVG Source** view.

### 2. Videos & Motion Demos (`.mp4`, `.webm`, `.mov`)

- Native lossless playback (zero blurry GIF re-encoding).
- **Frame-by-Frame Stepping (`-1f` / `+1f`)** and playback speeds (`0.25x` to `2x`).
- **Pin Timestamp:** Inserts the exact `[@MM:SS.ms]` timecode into the revision bar so motion/video agents know the precise frame to adjust.

### 3. Live Websites & Agent Dev Servers (`.html` & `localhost`)

- HTML pages are shown with their own styles and scripts, also from tickets that are not merged yet. Natero serves only the folder of that page, only on your computer, and only while it is open.
- Development servers started by agents are listed when their address answers.
- Instant multi-viewport switching: **Desktop (`1440px`)**, **Laptop (`1280px`)**, **Tablet (`768px`)**, and **Mobile (`390px`)**.

## Direct Review-to-Agent Loop

From the bottom review bar, select the target role and click:

- **Approve** tells the agent that the result is accepted.
- **Request Revision** sends the file path, size, viewport or video time, and your remark. A running agent gets it at once, otherwise it waits in its inbox.
