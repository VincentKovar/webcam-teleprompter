<div align="center">

# Desktop Director, Your Teleprompter Studio

**Keep your eyes on the lens. Let your script direct the show.**

A modern browser-based teleprompter and presenter studio inspired by *Visual Communicator*. Your script scrolls beneath your webcam between crisp green reading arrows—while tagged lines automatically switch your live camera feed to slides, graphics, videos, web embeds, or screen shares. Includes virtual backgrounds and you can store your recordings on your PC or Google Drive.

<br />

<img src="./src/assets/images/readme_hero_studio_1796677735781.jpg" alt="Teleprompter Studio creator recording directly into webcam with script near lens" width="100%" />

</div>

---

## Why Desktop Director Teleprompter Studio?

Looking down at notes breaks your on camera connection. But just reading smoothly is only half the battle. Most creators still juggle slide clickers, OBS scenes, messy backgrounds, and file exports after every take.

**Desktop Director Teleprompter Studio** puts everything into one distraction-free workflow:

- **Eye-Line Reading Band** — Your script scrolls directly below your webcam lens between high-contrast green arrows (`▶ ◀`) so your eyes stay locked on the audience.
- **Script-Driven Visual Switching** — Tag any line in your script with a link, uploaded slide, video, or screen share. As that line crosses the green arrows, your stage transitions automatically.
- **Zoom / Meet / Teams-Style Virtual Backgrounds** — Apply real-time background blur, curated studio sets, custom uploaded backdrops, or green-screen chroma keying directly in the browser.
- **Pre-Selected Recording Storage** — Choose before hitting Record whether your finished video saves straight to a folder on your PC or uploads directly into a chosen Google Drive folder.
- **Float Near Camera** — Pop the prompter into an always-on-top floating strip (via Document Picture-in-Picture or top-edge camera dock) when recording inside Zoom, OBS, Loom, or Keynote.

---
<img width="1133" height="871" alt="Screenshot 2026-12-07 at 1 24 59 PM" src="https://github.com/user-attachments/assets/fd1618f3-66fd-4a47-bb38-f467a6e58571" />


## Live Cue Switching 

<p align="center">
  <img src="./src/assets/images/readme_cue_switching_1796677735270.jpg" alt="Live studio monitor showing presentation slide with corner picture-in-picture presenter camera" width="100%" />
</p>

Place your cursor on any line of your script and click **Tag media / link**, **Tag screen share**, or **Back to camera** in the editor toolbar—or type clean, portable tags directly into your script:

| Tag Syntax | What Happens When Line Reaches the Green Arrows |
| :--- | :--- |
| `[[SHOW: Q3 Deck \| https://...]]` | Switches full stage to your slide deck, image, video, PDF, or web embed |
| `[[SHOW+PIP: Chart \| local://...]]` | Shows the visual with a crisp corner picture-in-picture webcam overlay |
| `[[SCREEN: Live App Demo]]` | Switches to your connected screen or application window share |
| `[[SCREEN+PIP: Code Walkthrough]]` | Shows your shared screen with your corner webcam still visible |
| `[[CAMERA]]` | Switches smoothly back to your full-frame webcam |

> **Tip:** Press **`C`** at any moment during playback to jump immediately back to your camera—even if you are ad-libbing ahead of a `[[CAMERA]]` tag.

### Supported Content Sources

- **Local Files (Persisted in Browser IndexedDB):** Upload PNG/JPG/WebP graphics, MP4/WebM videos, or PDF slide decks directly inside the Cue Composer.
- **Smart Web Links & Embeds:** Paste URLs for **YouTube**, **Vimeo**, **Google Slides**, **Figma**, direct images/videos, or external web pages (with a one-click companion-tab escape hatch for sites that block framing).
- **Live Screen & Window Share:** Pre-connect any monitor, browser tab, or app window before your take so `[[SCREEN]]` cues switch instantaneously without interrupting your delivery.

<img width="432" height="392" alt="Screenshot 2026-12-07 at 1 28 51 PM" src="https://github.com/user-attachments/assets/c4f725a7-a57e-405d-a6a3-b703fdc0c7bf" />

---

## Real-Time Virtual Camera Backgrounds

Film from any room without worrying about what is behind you. Under the **Background** tab, preview your live webcam and pick a backdrop before pressing Start:

| Mode | Description |
| :--- | :--- |
| **Original** | Raw, unprocessed webcam feed with zero overhead |
| **Soft / Strong Blur** | Real-time person segmentation with adjustable edge feathering |
| **Studio Presets** | Three built-in broadcast-grade studio backdrops |
| **Custom Image** | Upload any image from your computer to use behind you |
| **Green Screen** | Fast offline chroma-key backdrop removal with sensitivity slider |

<table width="100%">
  <tr>
    <td width="33%" align="center">
      <img src="./src/assets/images/bg_studio_broadcast_1796676887567.jpg" alt="Broadcast Studio Preset" width="100%" />
      <br /><sub><strong>Broadcast Studio</strong></sub>
    </td>
    <td width="33%" align="center">
      <img src="./src/assets/images/bg_office_daylight_1796676887965.jpg" alt="Daylight Office Preset" width="100%" />
      <br /><sub><strong>Daylight Office</strong></sub>
    </td>
    <td width="33%" align="center">
      <img src="./src/assets/images/bg_loft_minimal_1796676888672.jpg" alt="Minimal Loft Preset" width="100%" />
      <br /><sub><strong>Minimal Loft</strong></sub>
    </td>
  </tr>
</table>

---

## Use Cases

<p align="center">
  <img src="./src/assets/images/readme_use_cases_1796677735642.jpg" alt="Creator and online course instructor speaking into webcam at studio desk" width="100%" />
</p>

### Vloggers & YouTube Creators
Record tight, energetic talking-head intros and essays in a single take. Tag B-roll clips, reference graphics, or corner-PiP screenshots right on the exact sentence you mention them—cutting editing time in half.

### Online Course Instructors & Educators
Walk students through PDF slide decks, diagrams, and live browser demos while maintaining natural eye contact. Switch between full-screen slides (`[[SHOW]]`), live coding windows (`[[SCREEN+PIP]]`), and direct-to-camera explanations (`[[CAMERA]]`) automatically.

### Executive Presentations & Keynotes
Deliver polished quarterly updates, investor briefings, or conference talks over Zoom, Google Meet, or recorded async video. Use **Float near camera** to pin your scrolling script directly beneath your laptop webcam while sharing slides in another window.

### Hardware Teleprompter Rigs
Using a physical beam-splitter glass teleprompter? Enable **Mirror** (`M`) for horizontal reflection and **Flip vertical** for inverted monitor rigs, then fine-tune text size (`24px`–`96px`) and column width (`35%`–`100%`) to match your glass.

---

## How to Use It

1. **Add Your Script**
   Paste or write your script in the editor. Live metrics below the box calculate your **word count**, **estimated read time**, and **words-per-minute pace** (excluding cue tags).
2. **Tag Visual Cues (Optional)**
   Place your cursor on any line and click **Tag media / link**, **Tag screen share**, or **Back to camera** to insert visual switching cues.
3. **Fine-Tune & Choose Background**
   - Adjust **Scroll speed** (`1`–`20`), **Text size**, **Width**, and **Arrow height** while watching the live 16:9 alignment preview.
   - Open the **Background** tab to enable your live studio camera, choose a virtual background, and optionally pre-connect a screen share.
4. **Pre-Select Recording Storage (Optional)**
   Open the **Recording** tab and choose:
   - **Preview only** — Run the prompter and live switcher without saving video.
   - **Save to PC** — Pick a destination folder or file on your computer ahead of time (with automatic browser download fallback).
   - **Google Drive** — Sign in with Google, choose or create a target Google Drive folder, and automatically upload your finished take when recording stops.
5. **Press Start**
   A `3, 2, 1` countdown gives you time to look into the lens before scrolling—and recording—begins.

> **Pacing Tip:** Start slower than you think. **Speed 5 or 6** feels slow when you test it silently, and completely natural once you are actually speaking out loud.

### Keyboard Controls

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play or pause scrolling (skips countdown if active) |
| `↑` / `↓` | Increase or decrease scroll speed live while talking |
| `←` / `→` | Nudge script backward or forward |
| `C` | Immediately switch stage back to your camera |
| `N` / `B` | Jump forward or backward to the next/previous cue |
| `M` | Toggle horizontal mirror for teleprompter glass rigs |
| `R` | Restart from the top with `3, 2, 1` countdown |
| `Esc` | Stop recording (if active) and return to the script editor |

---

## Local Installation & Development

### Prerequisites

- **Node.js** `20.x` or newer
- **npm** (included with Node.js)
- A modern desktop browser (**Chrome** or **Edge** recommended for Document Picture-in-Picture, File System Access folder picking, and WebGL background segmentation)

### Setup

1. **Clone the repository**
   ```bash
   git clone <your-repository-url>
   cd <repository-folder>
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

4. **Type-check and build for production**
   ```bash
   npm run lint
   npm run build
   npm run preview
   ```

### Google Drive Integration Notes

- Client-side Google Sign-In and Drive folder uploads are configured via `firebase-applet-config.json` using Firebase Authentication (`drive.file` and `drive.metadata.readonly` scopes).
- OAuth access tokens are held strictly in browser memory for the active session and cleared on sign-out.
- All scripts, settings, and uploaded cue/background files remain local to your browser (`localStorage` and `IndexedDB`).

---

## License

Built with React, TypeScript, Tailwind CSS, MediaPipe Vision, and Firebase Authentication.

## Author

Made by [Vincent Kovar](https://github.com/VincentKovar).
