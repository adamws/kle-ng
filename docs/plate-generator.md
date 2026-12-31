# Plate Generator

The Plate Generator creates switch and stabilizer cutouts for your keyboard layout, exporting to SVG, DXF, STL, and JSCAD formats for manufacturing processes like laser cutting or 3D printing.

<img src="/plate-generator-panel-light.png" class="docs-screenshot light-only" alt="Plate generator panel" />
<img src="/plate-generator-panel-dark.png" class="docs-screenshot dark-only" alt="Plate generator panel" />

::: warning
The Plate Generator does **not** prevent usage of settings which are not manufacturable in practice. Always validate your settings against your intended manufacturing method.
:::

## Overview {#overview}

Open the **Plate Generator** panel. The settings section is organized into five tabs:

- **Switch Cutouts** — Select switch type, stabilizer style, fillet radius, and kerf compensation
- **Holes** — Add corner mounting holes or custom holes at arbitrary positions
- **Outline** — Generate a border around the key cluster
- **3D** — Plate thickness, backside features for 3D export
- **JSON** — Edit, download, and upload plate settings as JSON for scripting and sharing configurations

## Typical Workflow

1. Complete your key layout design in the canvas editor.
2. Open the **Plate Generator** panel.
3. On the **Switch Cutouts** tab, select the switch type and any stabilizer options for your layout.
4. On the **Outline** tab, choose an outline type and set your margins.
5. If you need mounting holes, configure them on the **Holes** tab.
6. If exporting to STL or JSCAD, configure the **3D** tab: set plate thickness and enable any backside features as needed.
7. Review the live preview. The preview updates automatically as you change settings.
8. Click **Download** to export in your preferred format (SVG or DXF for laser cutting; STL or JSCAD for 3D printing).

::: tip
If specific keys need a different switch or stabilizer orientation (e.g., rotated stabilizers on a split spacebar), set the **Switch orientation** or **Stabilizer orientation** per key in the **Key Properties** panel before generating. See [Manufacturing Properties](./key-properties#switch-orientation) for details.
:::

## Switch Cutouts {#switch-cutouts}

Configure the shape and size of switch cutouts.

### Supported Switch Types

- Cherry MX
- Alps
- Kailh Choc (V1, V2, Mini)
- Gateron Low Profile 2.0/3.0
- Omron B3G

### Choosing Stabilizers {#choosing-stabilizers}

The stabilizer cutout has to match how your stabilizers are held: some are fixed to the **PCB** and only pass through the plate, others clip into the **plate**. The **Stabilizer Cutout Type** list is grouped the same way.

| Your stabilizers                             | Fixed to | Wire            | Cutout type                                                          |
| -------------------------------------------- | -------- | --------------- | -------------------------------------------------------------------- |
| Cherry MX style, screw-in or clip-in         | PCB      | Under the plate | **Cherry MX Basic**                                                  |
| The same, wire on either side of the key     | PCB      | Under the plate | **Cherry MX Bidirectional**                                          |
| Cherry MX style, plate mount                 | Plate    | Under the plate | **Cherry MX Spec**                                                   |
| Costar                                       | Plate    | Above the plate | **Costar**                                                           |
| Alps (Apple Extended Keyboard or Dell AT101) | Plate    | Not checked     | **Alps AEK** or **Alps AT101**                                       |
| Not decided yet, Cherry MX style or Costar   | Either   | Either          | **Cherry MX Spec + Costar**, see [below](#cherry-costar-stabilizers) |
| Kailh Choc or Gateron Low Profile            | Plate    | Not checked     | See [Low-Profile Stabilizers](#low-profile-stabilizers)              |

If you are not sure which Cherry MX style stabilizers you have, look at the bottom of the housing: PCB mount ones have pins or a screw hole there, plate mount ones do not.

**Cherry MX Tight** is a closer fit than Basic and may not accept third-party housings. **Cherry MX Spec Narrow** is Cherry MX Spec with the narrow wire channel on all key sizes.

<img src="/stabilizer-cutouts-light.svg" class="docs-screenshot light-only" alt="The nine stabilizer cutouts of a 2U key drawn to the same scale, grouped into PCB mount, PCB or plate mount and plate mount" />
<img src="/stabilizer-cutouts-dark.svg" class="docs-screenshot dark-only" alt="The nine stabilizer cutouts of a 2U key drawn to the same scale, grouped into PCB mount, PCB or plate mount and plate mount" />

_Cutouts of a 2U key seen from above, all at the same scale. The dashed square is the switch cutout._

### Which Stabilizers Fit Which Switches {#compatibility}

One keycap sits on the switch and on its stabilizers, so both need the same keycap mount, and they have to be made for the same height.

| Switch cutout             | Cherry MX, Costar | Alps | Choc V1 | Choc V2 | Gateron LP |
| ------------------------- | :---------------: | :--: | :-----: | :-----: | :--------: |
| Cherry MX                 |        ✅         |  ❌  |   ❌    |   ↕️    |     ↕️     |
| Cherry MX/Alps Hybrid     |        ✅         |  ✅  |   ❌    |   ↕️    |     ↕️     |
| Alps SKCM/L, SKCP         |        🟡         |  ✅  |   ❌    |   ❌    |     ❌     |
| Omron B3G                 |        🟡         |  🟡  |   ❌    |   ❌    |     ❌     |
| Kailh Choc V1 (CPG1350)   |        ❌         |  ❌  |   ✅    |   ❌    |     ❌     |
| Kailh Mini Choc (CPG1232) |        ❌         |  ❌  |   🟡    |   ❌    |     ❌     |
| Kailh Choc V2 (CPG1353)   |        ↕️         |  ❌  |   ❌    |   ✅    |     🟡     |
| Gateron Low Profile       |        ↕️         |  ❌  |   ❌    |   🟡    |     ✅     |

- ✅ **Made for each other.**
- 🟡 **Possible**, but check your parts:
  - _Alps and Omron B3G switches with Cherry MX or Costar stabilizers_ need a keycap set made for that, such as Tai-Hao's Alps keycaps. Omron B3G switches take Alps keycaps, but we found no source on their stabilizers.
  - _Choc V2 and Gateron Low Profile_ stabilizers are used with each other's switches. Keebio sells its Choc V2 stabilizers (type B) for both.
  - _Mini Choc_ switches have the keycap mount of Choc V1. We found no source on their stabilizers.
- ↕️ **Different height.** Both take keycaps with a Cherry MX mount, but low-profile switches and stabilizers are made for a lower keyboard.
- ❌ **No common keycap.** The keycap mounts differ.

For ↕️ and ❌ a warning appears over the preview, with a button that selects suitable stabilizers. You can ignore it: the plate is generated either way. With a **Custom Rectangle** switch cutout there is no warning.

### Low-Profile Stabilizers {#low-profile-stabilizers}

The distance between the two stabilizer stems depends on the type and the key size:

| Cutout type                        | 2U to 2.75U | 6.25U  |
| ---------------------------------- | ----------- | ------ |
| **Kailh Choc V1 (100mm spacebar)** | 24 mm       | 100 mm |
| **Kailh Choc V1 (76mm spacebar)**  | 24 mm       | 76 mm  |
| **Kailh Choc V2 type A**           | 23.8 mm     | 100 mm |
| **Kailh Choc V2 type B**           | 24 mm       | 100 mm |
| **Gateron Low Profile**            | 24 mm       | 100 mm |

<img src="/low-profile-stabilizer-cutouts-light.svg" class="docs-screenshot light-only" alt="The cutouts of a 2U key for Kailh Choc V1, Gateron Low Profile and both types of Kailh Choc V2 stabilizers, drawn to the same scale" />
<img src="/low-profile-stabilizer-cutouts-dark.svg" class="docs-screenshot dark-only" alt="The cutouts of a 2U key for Kailh Choc V1, Gateron Low Profile and both types of Kailh Choc V2 stabilizers, drawn to the same scale" />

- **Choc V1 spacebars** come with 76 mm or 100 mm between the stems. Measure your keycap; MBK spacebars have 100 mm. Shorter keys are the same in both.
- **Choc V2 stabilizers** come in two shapes. Type B, sold by Keebio, has housings that get narrower toward the wire. Type A has straight ones.
- **Other key sizes** get no cutout, because we know of no stabilizers for them. A warning over the preview lists the keys of 2U or more that were left out.
- **Plate thickness:** Gateron and Choc V1 stabilizers clip to a 1.2 mm plate, thinner than the default of 1.5 mm. For Choc V2 we found no value.
- **PCB:** all of them also need openings in the PCB, which the PCB Generator does not make. The wire hook of Choc V1 stabilizers, for example, reaches 3.5 mm below the top of the plate, and the PCB is only 2.2 mm below it.
- **Merge Cutouts** is worth turning on for Choc V2 type A and Gateron, whose cutouts run into the switch cutout.

::: warning
The low-profile cutouts follow published drawings but have not been tested with real stabilizers. For each Choc V2 type there was only one source. Make a small test piece before you order a plate. If the wire is on the wrong side of the key, set its **Stabilizer orientation** to 180°.
:::

### Plates for Cherry and Costar Stabilizers {#cherry-costar-stabilizers}

The **Cherry MX Spec + Costar** stabilizer cutout fits Cherry PCB mount, Cherry plate mount and Costar stabilizers, so you can choose the stabilizers after the plate is made. The Costar slot takes away part of the edge that Cherry plate mount stabilizers clip to, so they hold less firmly. If you already know which stabilizers you will use, pick their own cutout type instead.

### Fillet Radius

Rounds the corners of cutouts; the default is 0 (sharp corners). Useful for CNC routing where sharp internal corners are not achievable. Note: the upper limit for fillet values is dictated by geometry, not by actual application constraints.

### Size Adjustment (Kerf) {#kerf}

Kerf is the total width of material removed by the cutting tool (e.g., the laser beam). The cutout path shrinks by half the kerf value on each side so the final physical hole matches the intended size.

**Example:** A 14mm cutout with kerf 0.5mm is drawn at 13.5mm. The laser removes 0.25mm per side, resulting in a 14mm hole.

This is an **advanced** option and can often be left at 0. Negative values expand cutouts, which is useful for small adjustments in 3D printing.

### Merging Cutouts {#stabilizer-settings}

Combines overlapping shapes into single paths. Useful when stabilizer cutouts overlap with switch cutouts.

### Per-Key Orientation

To adjust the orientation of individual switch or stabilizer cutouts, set the **Switch orientation** or **Stabilizer orientation** property in the **Key Properties** panel. See [Manufacturing Properties](./key-properties#switch-orientation) for details.

### Rotary Encoder Mount {#rotary-encoder-mount}

Keys marked as **rotary encoders** (the _Rotary Encoder_ checkbox in the **Key Properties** panel) use a dedicated EC11 cutout instead of the selected switch shape. They never receive stabilizer or snap-notch cutouts.

The **Handwired rotary encoder mount** checkbox controls how these keys are cut:

- **Off (default)** — For builds with a PCB. The encoder is soldered to the PCB and sits in a normal switch position, so the plate gets a standard 14 × 14 mm switch cutout.
- **On** — For handwired builds with no PCB. The plate gets a circular screw-in cutout (plus a backside clearance pocket in STL/JSCAD exports) so the encoder can be fixed by its threaded bushing and nut.

::: warning
A screw-mounted encoder body will not fit between a plate and a PCB. Only enable this for handwired builds.
:::

## Holes {#holes}

### Corner Mounting Holes

Places holes at each corner of the plate at a specified distance from the edge. Requires outline generation to be enabled.

### Custom Holes

Add holes at arbitrary positions using keyboard units (U). The reference position (0,0) is marked with a red cross in the preview.

## Outline {#outline}

Generate a border around the key cluster.

### Outline Types

| Type            | Description                                                                        |
| --------------- | ---------------------------------------------------------------------------------- |
| **None**        | No outline generated                                                               |
| **Rectangular** | Axis-aligned bounding box with independent top/bottom/left/right margins (default) |
| **Tight**       | A convex hull that encloses the key cluster, expanded by a single uniform margin   |

The **Tight** outline is useful for non-rectangular layouts or split keyboards. **Ghost keys** (keys with the _Ghost_ property enabled) are included in the hull calculation without producing switch cutouts — place them at the edges of the layout to fine-tune the outline shape.

### Configuring the Outline

| Setting                | Description                                                                                                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Margin / Margins**   | Distance from cutout bounds to outline edge (switch and stabilizer cutouts are considered; holes are not)                                                                        |
| **Fillet Radius**      | Rounds corners of the outline                                                                                                                                                    |
| **Merge with Cutouts** | Place cutouts and outline in a single file; if separate, both files download together as a `.zip`, and the outline file shares the same (0,0) origin for easier CAD/CAM handling |

## 3D Settings {#3d-settings}

Configure plate thickness and backside features for 3D export formats (STL, JSCAD). All 3D tab controls are disabled when outline is set to **None**.

### Plate Thickness

Thickness of the plate in millimeters. This value is used in STL and JSCAD exports. Maximum practical thickness depends on your intended manufacturing method and backside feature depths.

### Backside Features

#### Cut Depth

Sets the depth in millimeters of all backside cuts from the back face. This applies to all enabled backside features and stabilizer clearance pockets. The maximum value is `thickness − 1 mm`. Set to `0` to disable all backside cuts (useful for thin plates, e.g. 1–1.5 mm, where backside features are not needed).

#### Cherry MX Snap Notch

When enabled, a 7 mm × 17 mm rectangular notch centered on each switch cutout is subtracted from the back face of the plate. This allows Cherry MX switches to snap into a thick plate for mechanical retention. This feature is 3D-only and does not appear in SVG or DXF output.

### Stabilizer Clearance Pockets

When **Cut Depth** is greater than 0, the generator automatically cuts stabilizer clearance pockets on the back face. These require no configuration and are generated regardless of whether any named backside feature (e.g. Snap Notch) is enabled. The pocket shape depends on the stabilizer type; MX stabilizer pockets are symmetric about the switch centre. On keys taller than wide, where the stabilizer runs vertically, the pocket turns with it. Stabilizer clearances are 3D-only and do not affect SVG or DXF output.

**When you need them:** the housings of Cherry MX style stabilizers are wider below the plate than the cutout, and their wire runs there too. Without a pocket they fit plates up to about 1.8 mm thick, or 2.2 mm with the roomier **Cherry MX Basic** and **Bidirectional** cutouts. For a thicker plate, set **Cut Depth** to the plate thickness minus 1.5 mm, for example 3.5 mm for a 5 mm plate. A warning over the preview tells you when the pockets are missing or too shallow, with a button that sets this depth. This leaves a 1.5 mm ledge around the cutout, which plate mount stabilizers need to clip to. Choc V1 and Gateron Low Profile stabilizers need a ledge of 1.2 mm, so for them the warning appears on the default 1.5 mm plate too, and suggests a depth of 0.3 mm.

<img src="/stabilizer-section-light.svg" class="docs-screenshot light-only" alt="Two cross-sections through a Cherry MX PCB mount stabilizer: in a 1.5 mm plate it has free space below the plate, in a 5 mm plate it sits in a pocket cut from the back" />
<img src="/stabilizer-section-dark.svg" class="docs-screenshot dark-only" alt="Two cross-sections through a Cherry MX PCB mount stabilizer: in a 1.5 mm plate it has free space below the plate, in a 5 mm plate it sits in a pocket cut from the back" />

_Cross-section through one stem of a Cherry MX PCB mount stabilizer. Grey: housing, yellow: stem, orange: wire._

<img src="/stabilizer-pocket-back.png" class="docs-screenshot" alt="Back of a 5 mm plate with a 2U stabilizer in its clearance pocket, the wire running between the two housings" />

_The same 5 mm plate from the back: one pocket holds both housings and the wire. Stabilizer model: [KiSwitch](https://github.com/kiswitch/kiswitch), MIT license._

::: warning
Costar, Alps and Kailh Choc V2 pockets have not been validated: they are only as large as the cutouts. The Choc V1 and Gateron Low Profile pockets follow the manufacturers' drawings. Check them against your actual stabilizers before manufacturing.
:::

## Preview {#preview}

The results have three tabs: **2D** with the cutouts and the outline, **3D** with the finished plate, and **JSCAD** with the script. They work like the preview of the PCB Generator: the tools are in the toolbar on the right edge, warnings lie over the bottom, and the status bar shows what the mouse does and the size of the plate.

To ignore a warning, minimize it with the **–** button. Only its icon stays, on the left; hover it to read the warning, or click it to open it again.

- **Zoom in**, **Zoom out** — Or hold `Ctrl` (or `Cmd`) and turn the mouse wheel, or pinch on a trackpad. Without the key the wheel scrolls the page, except in fullscreen, where it zooms
- **Zoom to fit** (2D) — Shows the whole plate again. To pan, drag with the middle mouse button (the scroll wheel), or hold `Space` and drag, as in the PCB Generator
- **Copy to clipboard** (JSCAD) — Copies the script
- **Fullscreen** — Opens the preview over the whole page. Press **Esc** or the same button to return

On a touchscreen, one finger scrolls the page, and two fingers pan and zoom the plate. In fullscreen one finger works on the plate too: it pans the 2D view and rotates the 3D one.

### 3D Preview {#3d-preview}

Drag to rotate the plate, and drag with the middle (or right) button, or with `Space` held, to pan. The toolbar also has:

- **Reset view** (house icon) — Returns the camera to the auto-fit position
- **Solid** — Renders the plate as a solid mesh (default view)
- **Wireframe** — Renders the plate in wireframe mode, useful for inspecting internal geometry and backside features
- **Switches & stabilizers** (keyboard icon) — Shows 3D models of the switches and stabilizers where they sit in the plate, to check clearances. In the wireframe view they are outlines too. They are for the preview only and are not exported

There are models for Cherry MX and Kailh Choc V1 (CPG1350) switches, for Cherry MX PCB mount stabilizers, which are shown with every Cherry MX stabilizer cutout, and for Kailh Choc V1 and Gateron Low Profile stabilizers. When the plate has nothing with a model, the button is disabled and its tooltip says why. When only the switches or only the stabilizers have one, the others are left out. Rotary encoders have no model. The low-profile stabilizers are simplified models made from the manufacturers' drawings, the others come from [KiSwitch](https://github.com/kiswitch/kiswitch), MIT license.

<img src="/plate-generator-3d-preview-light.png" class="docs-screenshot light-only" alt="Plate Generator with the 3D results tab open, showing a solid plate with switch and stabilizer cutouts, the toolbar on the right edge and the status bar with the plate's size" />
<img src="/plate-generator-3d-preview-dark.png" class="docs-screenshot dark-only" alt="Plate Generator with the 3D results tab open, showing a solid plate with switch and stabilizer cutouts, the toolbar on the right edge and the status bar with the plate's size" />

The 3D view needs an outline. While **Outline** is set to **None**, the 3D tab asks you to enable one, and the **Download STL** and **Download JSCAD** buttons are hidden.

The camera position is preserved across plate regenerations. Click **Reset view** to return to the default auto-fit view after panning or rotating.

## JSON Settings {#json-settings}

The **JSON** tab provides direct access to plate settings as formatted JSON. This is useful for power users who want to:

- Edit multiple settings at once
- Share or version-control configurations as files
- Build or modify settings programmatically

<img src="/plate-generator-json-tab-light.png" class="docs-screenshot light-only" alt="Plate Generator JSON tab with Apply, Reset, Defaults, Download and Upload buttons above the settings JSON and an In sync status bar" style="max-width:374px" />
<img src="/plate-generator-json-tab-dark.png" class="docs-screenshot dark-only" alt="Plate Generator JSON tab with Apply, Reset, Defaults, Download and Upload buttons above the settings JSON and an In sync status bar" style="max-width:374px" />

### Using the JSON Editor

The JSON editor displays the current settings in real-time. Use it to:

- **Edit settings directly** — Modify values and click **Apply** (or press Ctrl+Enter) to apply changes to the preview
- **Reset** — Discard unsaved edits and revert to the last applied settings
- **Defaults** — Load the default settings into the editor. Settings are saved in your browser between sessions; this is how to start over. Click **Apply** to use the defaults, or **Reset** to keep your current settings
- **Download** — Save the current settings as a `plate-settings.json` file
- **Upload** — Load a previously saved `plate-settings.json` file. If valid JSON is provided, it applies immediately; if there are syntax errors, the editor loads the file so you can fix it
- **Resize** — Drag the handle below the editor to adjust its height

The status bar at the bottom shows:

- `In sync` when the editor matches applied settings
- `Modified — press Apply or Ctrl+Enter to apply` when unsaved changes exist
- `Defaults loaded — press Apply to use them` after clicking **Defaults**
- Error or warning messages if the JSON is invalid

### JSON Format

All sections and fields are optional — omitted fields fall back to defaults. Here is a representative example showing all available sections:

```json
{
  "cutout": {
    "switchType": "cherry-mx-basic",
    "stabilizerType": "mx-basic",
    "switchFilletRadius": 0,
    "stabilizerFilletRadius": 0,
    "kerf": 0,
    "merge": false
  },
  "holes": {
    "mounting": {
      "diameter": 3,
      "edgeDistance": 3
    },
    "custom": [{ "diameter": 3, "offsetX": 0, "offsetY": 0 }]
  },
  "outline": {
    "outlineType": "rectangular",
    "marginTop": 5,
    "marginBottom": 5,
    "marginLeft": 5,
    "marginRight": 5,
    "filletRadius": 1,
    "mergeWithCutouts": true
  },
  "thickness": 1.5,
  "threed": {
    "backsideFeatures": [{ "type": "cherry-mx-snap-notch" }],
    "backsideDepth": 1.2
  }
}
```

**Switch types:** `"cherry-mx-basic"`, `"cherry-mx-openable"`, `"cherry-mx-alps-hybrid"`, `"alps-skcm"`, `"alps-skcp"`, `"kailh-choc-cpg1350"`, `"kailh-choc-cpg1350-tight"`, `"kailh-choc-cpg1353"`, `"kailh-choc-cpg1232"`, `"gateron-low-profile"`, `"omron-b3g"`, `"custom-rectangle"` (for custom-rectangle, add `"width"` and `"height"` fields inside `cutout`)

**Stabilizer types:** `"mx-basic"`, `"mx-bidirectional"`, `"mx-tight"`, `"mx-spec"`, `"mx-spec-narrow"`, `"mx-spec-costar"`, `"costar"`, `"alps-aek"`, `"alps-at101"`, `"none"`

**Outline types:** `"none"` (no outline), `"rectangular"` (axis-aligned with independent margins), `"tight"` (convex hull with single margin — use `"tightMargin"` instead of the four directional margins)

**Presence rules:**

- `holes.mounting` present implies corner mounting holes are enabled
- `holes.custom` present implies custom holes are enabled
- `stabilizerFilletRadius` is omitted when `stabilizerType` is `"none"`
- `cutout.rotaryEncoderHandwired` (boolean, default `false`) enables the handwired screw-in encoder mount
- `threed` section is omitted when no backside features are enabled and `backsideDepth` is `0` (both default)

**3D section fields:**

- `backsideFeatures` — Array of enabled 3D features. Presence in the array means enabled. Currently supported types: `"cherry-mx-snap-notch"`
- `backsideDepth` — Shared cut depth in millimeters for all backside features and stabilizer clearance pockets. Set to `0` (default) to disable all backside cuts

## JSCAD Format

The exported JSCAD file uses **OpenJSCAD v2** format. Open it in the online viewer at [openjscad.xyz](https://openjscad.xyz/).

After generating a plate, the JSCAD script is shown in the results area. Use **Fullscreen** in its toolbar to read the full script over the whole page, and **Copy to clipboard** to copy it.

## Using Ghost Keys to Shape the Outline

The **Ghost** key property (in the **Key Properties** panel) marks a key as invisible — it is included in outline hull calculations but produces no switch cutout. This lets you control the outline shape in ways that the key cluster alone cannot:

- Extend the outline past the edge of the cluster (place a ghost key outside the normal key area)
- Protect clearance for a USB connector or encoder by placing a ghost key in that space
- Smooth corners on an irregular layout by placing ghost keys at extremes of the hull

Ghost keys appear as faint transparent rectangles on the canvas so they remain visible while editing.

| Without ghost keys                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | With ghost keys                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| <a href="https://editor.keyboard-tools.xyz/#share=NrDeCIA9wLgZgHQFYA04CGsAMBfN4BdFMKWAJmTQE9YBaLBADgHYk9xwUJoYBGdwsW6wklcDRj0mrAfiIkJUlqnAB3WL2SyO84fDGKGcGXKGkYFFYelt8Xc-1Mkeoq3QbLZEABYatTiGtlNHU+fw4A80Q3SSMTHTMeS2p3Gy8HAV1zVxTYtMig1hC-WwiE51gANgNUyrIVXzDSwQr9GKl4lr1k8VTPOz1Hcr0c3rz+4bGlIrUS7S6omrzjZqykpenm+x4hhZ4GdoZOyIAnWDgsNBOeapUTiQAWBHq0HdzaXcjGsnTv+bXyJkCEA" target="_blank" rel="noreferrer" class="ext-link"><strong>Layout</strong></a> <img src="/plate-example-layout-no-ghost-light.png" class="docs-screenshot light-only" alt="Layout without ghost keys" /><img src="/plate-example-layout-no-ghost-dark.png" class="docs-screenshot dark-only" alt="Layout without ghost keys" /> | <a href="https://editor.keyboard-tools.xyz/#share=NrDeCIA9wLgZgHQFYA04CGsAMBfN4BdFMKWAJmTQE9YBaLBADgHYk9xwUJoYBGdwsW6wklcDRj0mrAfiIkJUlqnAB3WL2SyO84fDGKGcGXKGkYFFYelt8Xc-1Mkeoq3QbLZEABYatTiGtlNHU+fw4A80Q3SSMTHTMeS2p3Gy8HAV1zVxTYtMig1hC-WwiE51gANgNUyrIVXzDSwQr9GKl4lr1k8VTPOz1Hcr0c3rz+4bGlIrUS7S6omrzjZqykpenm+x4hhZ4GdoZOyIAnWDgsNBOeapUTiQAWBHq0HdzaXcjGsnTv+bXyJkzIo4GgAOawAAuJwArgBTTIEIA" target="_blank" rel="noreferrer" class="ext-link"><strong>Layout</strong></a> <img src="/plate-example-layout-ghost-light.png" class="docs-screenshot light-only" alt="Layout with ghost keys" /><img src="/plate-example-layout-ghost-dark.png" class="docs-screenshot dark-only" alt="Layout with ghost keys" /> |
| **Output** <img src="/plate-example-output-no-ghost-light.png" class="docs-screenshot light-only" alt="Plate output without ghost keys" /><img src="/plate-example-output-no-ghost-dark.png" class="docs-screenshot dark-only" alt="Plate output without ghost keys" />                                                                                                                                                                                                                                                                                                                                                                                                                                       | **Output** <img src="/plate-example-output-ghost-light.png" class="docs-screenshot light-only" alt="Plate output with ghost keys" /><img src="/plate-example-output-ghost-dark.png" class="docs-screenshot dark-only" alt="Plate output with ghost keys" />                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## Troubleshooting

### Cutouts at Wrong Positions

**Cutouts appear at wrong positions** — Verify that your layout uses the correct mm/U spacing in **Keyboard Metadata**. Cherry MX standard is 19.05 mm/U. Kailh Choc V1 is typically 18 mm/U horizontally and 17 mm/U vertically. A mismatch here causes cutouts to be placed at wrong physical distances. When the spacing is unusual for the selected switch cutout, a warning at the bottom of the preview offers to change it.

### Stabilizer Orientation Issues

**Stabilizer cutout is the wrong orientation** — Set the **Stabilizer orientation** on individual keys in **Key Properties**. Values must be a multiple of 90°. See [Manufacturing Properties](./key-properties#switch-orientation) for guidance.

### Outline Coverage

**Outline doesn't wrap closely enough** — Switch to the **Tight** outline type. Use ghost keys to extend coverage to areas the key cluster doesn't reach.

### Kerf Settings

**Kerf value to use** — 0 is correct for many laser cutters where you want to program exact dimensions. Ask your cutting service for the actual kerf (typically 0.1–0.5 mm for laser cutting). Use negative kerf to expand cutouts (sometimes useful for FDM 3D printing where plastic shrinks slightly).

## Credits

Based on [ai03 Plate Generator](https://kbplate.ai03.com/) and [swillkb Plate & Case Builder](http://builder.swillkb.com/).

## External References

- [3D printed keyboard prototype with FreeCAD](https://adamws.github.io/3d-printed-keyboard-prototype-with-freecad/)
