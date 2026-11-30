---
name: ecad-format
description: >
  Read, write, and generate the ecad editor document format (an incremental log
  where each line is `{outer JSON}||{inner JSON}`).
  Use when you need to generate ecad-format data to draw diagrams, write or modify
  page / symbol / macro / plot-frame .txt files or project-source.txt, interpret
  format files, or debug primitive fields (matrix, points, origin, fill, etc.).
  The skill includes coordinate conventions, primitive field tables, complete
  examples, and generation/validation scripts.
---

# ecad Document Format

ecad canvas data is not one big JSON object — it is a **log with one incremental
operation per line**. Concatenating several lines gives you a document; the editor
replays them according to the logical clock of `ticket` to arrive at the final image.

This document is self-contained: section 3 and `references/primitives.md` describe every key
the format accepts, and the scripts in `scripts/` can generate and validate files.

## 1. Line Syntax

```
{outer JSON}||{inner JSON}
```

- The separator is always `||`, one record per line.
- Outer layer: `{"type":"<primitive type>","ticket":<increasing integer>,"uuid":"<element id>","client":"<client id>"}`
  - `client` is optional; `ticket` must be **strictly increasing** within the same document
    (the editor only accepts larger tickets).
  - `uuid` is the element's unique id, usually 8 alphanumeric characters; it must not contain `|`.
- Inner layer: the primitive data. **Do not write `uuid` / `type` again** — they live in the outer layer.
- To delete an element: write an empty string `""` as the inner layer, or add `"isDelete":true` to the outer layer.
- A document starts with DOCHEAD; a single file may contain multiple documents in sequence
  (each document has its own DOCHEAD).

### Document Header

```
{"type":"DOCHEAD"}||{"docType":"PAGE","client":"agent001","uuid":"a1b2c3d4"}
```

`docType` values (`EHeaderType`):

| docType         | Meaning                           |
| --------------- | --------------------------------- |
| `PAGE`          | Page (schematic / layout drawing) |
| `VARIANT`       | Symbol variant (symbol geometry)  |
| `SYMBOL`        | Symbol metadata                   |
| `PLOTFRAME`     | Plot frame                        |
| `f`             | Table (form)                      |
| `MACRO-VARIANT` | Macro graphics data               |
| `PART`          | Part                              |
| `PROJECT`       | Project                           |
| `LAYER`         | Layer                             |

The most commonly used types for drawing are `PAGE` (page) and `VARIANT` (symbol
variant); both have exactly the same primitive syntax.

## 2. Coordinates and Units

- Coordinates are in **px**; `1 mm = 3.937007874 px` (100 DPI, `1 px = 0.254 mm`).
- The origin is at the **top-left** corner of the page; x goes right and y goes **down**
  (same as screen coordinates), with no flipping.
- A4 landscape 297×210 mm ≈ `1169.29 × 826.77 px`; A3 landscape 420×297 mm ≈ `1653.54 × 1169.29 px`.
- Angle fields (`rotation`) are in **degrees**; arc `startAngle` / `endAngle` are in **radians**.
- `color` uses `#RRGGBB`; you can also write `null` to follow the `layer`.

## 3. Common Primitive Structure

Every primitive may have these common keys:

```ts
{
  zIndex: number;        // required, drawing order, larger = on top
  parentUuid?: string;   // owning parent (e.g. symbol attributes)
  targetUuid?: string;   // override target; usually accompanied by parentUuid
  groupUuid?: string;    // uuid of the owning group, must be 8 characters
}
```

Style keys (`strokeWidth` / `strokeStyle` / `color` / `hide` / `fill`):

- `strokeWidth`: number or `null` (`null` = follow the layer)
- `strokeStyle`: `0` solid, `1` dash, `2` dot, `3` dash-dot (or `null`)
- `color`: `#RRGGBB` or `null`
- `hide`: boolean or `null`
- `fill`: `0` none, `1` solid, `2` grid, `3` horizontal lines, `4` vertical lines, `5` diamond grid, `6` diagonal left, `7` diagonal right
- `layer`: layer uuid string; use `""` when you don't know the layer (it falls back to the
  default layer but logs an error). When modifying an existing project, the most reliable
  approach is to reuse the `layer` value from some primitive in that project.

### Required Keys per Primitive (Quick Reference)

See `references/primitives.md` for full details. `base` means it includes `zIndex` and the optional `groupUuid`.

| type                         | Required (keys checked by the template)                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `rect`                       | base, strokeWidth, strokeStyle, color, hide, fill, rotation, matrix, rounded, radius, layer             |
| `line`                       | base, strokeWidth, strokeStyle, color, hide, points, layer                                              |
| `polyline`                   | base, strokeWidth, strokeStyle, color, hide, fill, closed, points, layer                                |
| `circle`                     | base, strokeWidth, strokeStyle, color, hide, fill, cx, cy, r, layer                                     |
| `ellipse`                    | base, strokeWidth, strokeStyle, color, hide, fill, rotation, cx, cy, rx, ry, layer                      |
| `arc`                        | base, strokeWidth, strokeStyle, color, hide, cx, cy, startAngle, endAngle, sweep, r, layer              |
| `bezier`                     | base, strokeWidth, strokeStyle, color, hide, d, layer                                                   |
| `text`                       | base, origin, text, fontSize, color, rotation, fontFamily, hide, bold, italic, underline, matrix, layer |
| `image`                      | base, matrix, rotation, content, hide, filename, layer                                                  |
| `symbol`                     | base, code, logic, srcUuid, srcVariantUuid, x, y                                                        |
| `connection-point`           | base, direction, code, x, y                                                                             |
| `group`                      | inner layer `{}` (for nested groups use `{"groupUuid":"..."}`)                                          |
| `symbol-attr`                | text fields + attrUuid, display, show, o, x, y, parentUuid, text                                        |
| `project-attr` / `page-attr` | text fields + attrUuid, src                                                                             |
| `connection-point-attr`      | text fields + parentUuid, attrUuid, display, o, x, y                                                    |
| `ph` (placeholder)           | text fields + attrUuid, src, x, y                                                                       |
| `dimension-length`           | base, x1,y1,x2,y2,x3,y3, direction, isSizeAuto, textData                                                |
| `dimension-angle`            | base, x1,y1,x2,y2, angleX, angleY, isSizeAuto, textData                                                 |
| `dimension-radius`           | base, x1,y1,x2,y2, isSizeAuto, textData                                                                 |
| `plot-frame`                 | srcUuid                                                                                                 |
| `macro-attr`                 | text                                                                                                    |

"Text fields" means: `zIndex, layer, origin, fontSize, color, rotation, fontFamily, hide, bold,
italic, underline`, plus `matrix` (when `symbol-attr` / placeholders etc. use `x,y`, do not include `matrix`).

> The validation rule is "**as many keys as the template has**". If one key is missing, the
> whole line is discarded and `没有通过验证器` ("did not pass the validator") is printed; extra
> keys are trimmed by `validate()`, but the model side may report "too many".

## 4. How to Write Geometry Fields

### rect: matrix is the transform of the unit square

`matrix = [scaleX, skewY, skewX, scaleY, tx, ty]` maps the unit square `(0,0)-(1,1)` onto the
screen. So a rectangle with "top-left at (x,y), width w, height h" is written as:

```json
"matrix": [w, 0, 0, h, x, y]
```

**The matrix already includes rotation**. `rotation` is just a redundant record of the same
angle (used for editing and compatibility) and must agree with `matrix`; write `0` when not
rotated. For a rotation of θ degrees around the top-left corner:

```
matrix = [w*cosθ, w*sinθ, -h*sinθ, h*cosθ, x, y]
```

(In a canvas with y pointing down, positive angles look clockwise on screen.) `rounded` is
whether corners are rounded; `radius` is the corner radius in px.

### Other Shapes

- `line` / `polyline`: `points: [x1,y1,x2,y2,...]` in absolute screen coordinates; `polyline`
  uses `closed` to close the path.
- `circle`: `cx, cy, r` (px).
- `ellipse`: `cx, cy, rx, ry, rotation`.
- `arc`: `cx, cy, r, startAngle, endAngle, sweep`; angles are in radians. `sweep` of `0` is
  clockwise, `1` is counter-clockwise (**opposite of SVG**). Angles are computed in the
  y-down canvas coordinate system: `0` points right, `π/2` points down.
- `bezier`: write `d` as an SVG path string.
- `text`: `matrix = [1,0,0,1,x,y]`, position is the anchor; `origin` determines which side of
  the text the anchor is on:

  | origin | Meaning              | origin | Meaning       |
  | ------ | -------------------- | ------ | ------------- |
  | 0      | top-left             | 5      | bottom-center |
  | 1      | middle-left          | 6      | top-right     |
  | 2      | bottom-left (common) | 7      | middle-right  |
  | 3      | top-center           | 8      | bottom-right  |
  | 4      | center               |        |               |

  `fontSize` is in px (`mm × 3.937`); `fontFamily` must not be empty (commonly `"SimSun"`).

### Symbols and Connection Points

- A `symbol` on a page is only a "reference": `srcUuid` points to a symbol in the project,
  `srcVariantUuid` points to a variant, and `x,y` is the placement point. Do not invent a
  symbol when no corresponding symbol data exists — draw with basic primitives instead.
- `connection-point`: `direction` is `0` up, `1` right, `2` down, `3` left; `code` is the port number.
- `symbol-attr`'s `parentUuid` points to the uuid of the owning symbol / connection point;
  `attrUuid` is the attribute id.

## 5. Groups and Overrides

- Groups: first write an outer line `{"type":"group","uuid":"<8-char id>"}` with inner `{}`;
  member primitives carry `"groupUuid":"<the same 8-char id>"`.
- Overrides: `targetUuid` + `parentUuid` means this line overrides the target primitive
  (commonly used for symbol variants); the target must already exist.

## 6. Generation and Validation

The skill ships with a dependency-free generation/validation script. Paths below are relative
to this skill's directory:

```bash
# Generate a demo page (stdout)
node scripts/ecad-page.mjs --demo > page.txt

# Generate from a scene JSON
node scripts/ecad-page.mjs scene.json > page.txt

# Validate a document
node scripts/ecad-page.mjs --check page.txt
```

The scene JSON looks like:

```json
{
  "docType": "PAGE",
  "docUuid": "a1b2c3d4",
  "client": "agent001",
  "meta": { "name": "Example Page", "pageType": 1, "description": "", "structureValue": {} },
  "atoms": [
    { "type": "rect", "x": 80, "y": 180, "w": 170, "h": 90, "layer": "" },
    { "type": "text", "x": 165, "y": 225, "text": "Power", "origin": 4, "fontSize": 16, "layer": "" }
  ]
}
```

The script expands shorthand (`x/y/w/h`, `points`, `cx/cy/r`, …) into the full set of fields
required by the template, and automatically fills in `zIndex`, `ticket`, and `uuid`. For more
complex primitives you can pass `{ "type": "...", "data": { ...complete inner layer... } }`
through as-is.

**Always run `--check` after generating**, then verify manually:

- Every line contains `||`, and both layers are valid JSON;
- The document starts with DOCHEAD and `ticket` is increasing;
- Primitive keys are complete (per the table above), `matrix` has 6 numbers, `points` has an even count;
- Coordinates fall within the page bounds (A4 landscape reference: 1169×827 px).

## 7. Common Pitfalls

1. Do not write `uuid` or `type` in the inner layer.
2. If `ticket` is duplicated or goes backwards, the later line is ignored.
3. `rect`'s `matrix` is not `[x,y,w,h]` but `[w,0,0,h,x,y]`.
4. `arc` uses radians, and `sweep` is the opposite of SVG.
5. `polyline` must include `fill` and `closed`; `line` / `arc` / `bezier` must not include `fill`.
6. `text` is positioned with `matrix`; `symbol-attr` in a page document is positioned with
   `x,y` (no `matrix`).
7. `groupUuid` must be 8 characters; the outer `uuid` must not contain `|`.
8. Values like `[0,0,0,1,1,0]` in `matrix` are just template placeholders; you must replace
   them with real values when generating (otherwise the shape degenerates).
