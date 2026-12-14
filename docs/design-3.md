# FrameFlow 3 design: one theme, no AI tells

This pass replaces the 2.x "editorial studio" look ([redesign.md](redesign.md)) across the
app, the backdrops, the icon and the new landing page. The features, the screens and their
order are unchanged. What changed is every colour, typeface, label and surface, and the
reasons are below.

![The studio after this pass](media/3/studio.webp)

## Why

2.x looked like many generated interfaces: warm ivory paper, a lavender accent, an
Instrument Serif and Inter pairing, uppercase tracked labels, pill chips, glows and a
"luminous" gradient backdrop. None of those said anything about recording a product. The
result was pleasant but could have been any app.

### Audit of 2.x

| Sign | Where it was |
|---|---|
| Beige/ivory background | `paper #F7F5F0`, `sunk #EFEEE9`, the Editorial and Canvas backdrops |
| Lavender accent and purple gradients | `lavender #AA9ACF` for selection and focus; the Aura backdrop (violet to pink); the icon |
| Coral as a second accent | recording state, cuts, destructive actions |
| Instrument Serif + Inter | display headings, project names, empty state |
| Uppercase, tracked labels | panel section titles, the record screen, export rows |
| Pill chips everywhere | Moment treatments, badges, aspect ratios |
| Glow and shimmer | the cursor halo tint, the shimmer loader, hover lift on cards |
| Decorative illustrations | SVG drawings on Home and the empty state |
| Grain | the Canvas backdrop's paper noise |
| Uneven sizes | 10, 10.5, 11.5, 12.5 and 13.5 px text side by side |
| Vague copy | "Make something worth showing", "calm, editorial studio" |

## Direction

- **Product.** Records a tab, a window or the screen and turns it into a framed product film
  with camera moves.
- **Character.** Exact, unfussy, a little cinematic.
- **World.** An edit bay: timecode, viewfinder marks, monitor grey, one tally light.
- **Moments.** The composed frame in the preview and the Moments strip. On the landing page,
  the film and the before/after stills. Everything else stays quiet.
- **Signature.** Viewfinder corner marks and monospaced timecode. The corners are the
  icon, the Record screen's surface cards and the frame around the landing film. Timecode
  sits on Moment cards, the transport and the landing captions.

## The theme

One cool graphite ramp for every surface, and one signal orange, the tally light, used for
the primary mark, selection and Moments. Nothing else is coloured.

| Token | Value | Use |
|---|---|---|
| `paper` | `#F5F6F7` | App and page background |
| `surface` | `#FFFFFF` | Cards, sheets, inspector |
| `sunk` / `sunk-2` | `#ECEEF0` / `#E1E4E7` | Wells, inactive segments, tracks |
| `ink` | `#141619` | Primary text, primary buttons in the app |
| `ink-2` | `#4B5159` | Secondary text |
| `ink-3` | `#6A7179` | Muted text (4.5:1 on paper, 4.9:1 on white) |
| `line` / `line-soft` | `#D9DDE1` / `#E6E9EC` | Hairlines |
| `accent` | `#E5471B` | Signal orange: Moments on the scrubber, selection frames, the record dot |
| `accent-ink` | `#B5360C` | Orange as text on light surfaces |
| accent fill | `#D23E12` | Orange buttons with white text (4.7:1), landing page only |
| `alert` | `#C9372C` | Errors, cuts, destructive actions |
| `ok` | `#2F8F5B` | Export finished |

Primary buttons inside the app are ink, so the orange stays rare there. On the landing
page the one call to action, "Try it now", is orange.

### Type

- **Geist** for everything, at 400 and 500. Hierarchy comes from size and colour.
- **Geist Mono** for timecode, durations, zoom figures, keycaps and badges.
- Scale: 11, 12, 13, 14, 16, 20, 24, 32 px in the app; up to 64 px on the landing page. No
  uppercase labels, no italics, no negative tracking below 20 px.

### Shape and motion

- Radii: 8 for controls, 12 for cards and the preview, 16 for sheets. Badges are 4, not pills.
- One easing, `cubic-bezier(0.22, 1, 0.36, 1)`, 150 to 240 ms, on colour, opacity and
  transform only. Cards no longer lift on hover. The shimmer loader is a spinner.
- Shadows are neutral and small. No glows.

## Backdrops and styles

The five styles are flat, one hue each, with a slight tone shift inside that hue:

| Style | Backdrop | For |
|---|---|---|
| Chalk | `#F6F7F9 → #EBEEF1` | Near white, a thin shadow |
| Graphite (default) | `#E2E5E8 → #D1D5DA` | Mid grey, reads on any page |
| Slate | `#535C67 → #414952` | Cool dark grey |
| Night | `#191B1F → #0D0E11` | Almost black, for bright products |
| Signal | `#EA5124 → #DC4015` | The FrameFlow orange |

Editorial, Studio, Aura, Canvas and Midnight from 2.x still open and export exactly as
before in old projects. They are no longer offered for new ones, and an old backdrop only
appears in the Design panel when the open project uses it.

## Pass by pass

- **Spacing.** Text sizes collapsed to the scale above. Small and large buttons are 32 and
  48 tall. Menu rows are 32 tall with an 8 px radius.
- **Colour.** The token rename `lavender → accent`, `coral → alert`, `sage → ok` was applied
  everywhere. Moment badges went neutral: orange marks where a Moment is, it is not a label
  colour. The panel notice is a grey well, not a tinted alert.
- **Icons.** Lucide only, 16 px, 1.5 stroke, in the text colour.
- **Copy.** Plain, specific sentences: "Record your product, and FrameFlow frames it and moves
  the camera to what you clicked". "Building your Moments". On the web, the Record screen says
  what the browser can't see, Moments read "Change at 0:08" instead of "Click at 0:08", and
  the Cursor panel explains why there is no pointer to restyle. Mac-only copy ("Show in
  Finder", "stays on this Mac") is replaced in the browser.
- **Type.** Instrument Serif and Inter were removed, along with uppercase tracked labels.
- **Layout.** Home is a plain projects list with two actions. The Record screen is a split:
  surfaces on the left, sound and countdown with one primary action on the right.
- **Details.** Badges are mono and 4 px radius. Keycaps for shortcuts. The icon is a graphite
  tile with chalk viewfinder corners and an orange dot. No gradient.
- **Visuals.** The illustrations on Home and in the empty state are gone. The product's own
  frame is the only picture.
- **Motion.** No hover lift and no shimmer. The landing page has one entrance, the hero text.

## Before and after

| 2.x | 3 |
|---|---|
| ![2.x studio](media/04-studio-moments.png) | ![3 studio](media/3/studio-moments.webp) |
| ![2.x design panel](media/06-design.png) | ![3 design panel](media/3/design.webp) |
| ![2.x record setup](media/02-record-setup.png) | ![3 record in the browser](media/3/record.webp) |
| ![2.x home](media/13-home-projects.png) | ![3 home](media/3/home.webp) |

The 3 screenshots are of the web app with a real take of
[SafeScan](https://safescan-ten.vercel.app/app/) recorded through it
(`node scripts/demo/shots.mjs <dir> --site safescan`).
