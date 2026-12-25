# Cross-Role Preview Studio Guide (Photo · Video · Live Website)

Multi-agent teams don't only ship source code—they generate UI mockups, SVG marks, motion demos, documentation sites, and live web apps. The **Preview** tab (`Ctrl+5`) lets you inspect every deliverable and send structured feedback directly to the responsible agent.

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

- Automatically discovers `http://127.0.0.1:<port>` and `http://localhost:<port>` URLs printed by running agent terminals.
- Instant multi-viewport switching: **Desktop (`1440px`)**, **Laptop (`1280px`)**, **Tablet (`768px`)**, and **Mobile (`390px`)**.

## Direct Review-to-Agent Loop

From the bottom review bar, select the target role and click:

- **Approve** — logs approval and clears the item.
- **Request Revision** — dispatches a structured Agent Mail containing the file path, dimensions, viewport or video timestamp, and your exact revision instructions.
