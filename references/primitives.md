# Primitive Field Tables

Field source: the ecad protocol template definitions. This document is organized by "which keys appear in
the template"; all template keys must be present.

## Common Parts

```ts
type Base = {
  zIndex: number;        // required (except group)
  parentUuid?: string;
  targetUuid?: string;   // when present, parentUuid is usually required too
  groupUuid?: string;    // 8 characters
};

type StyleBase = {
  strokeWidth: number | null;
  strokeStyle: 0 | 1 | 2 | 3 | null;
  color: string | null;  // '#RRGGBB'
  hide: boolean | null;
  fill: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
};
```

`layer: string` records the layer in use; `""` means unspecified (rendering falls back to the default layer).

## Text Types

Keys shared by all text (template `templateText`):

```ts
{
  zIndex: number;
  layer: string;
  origin: 0|1|2|3|4|5|6|7|8;
  text?: string;
  fontSize: number;      // px
  color: string;         // '#RRGGBB'
  rotation: number;      // degrees
  fontFamily: string;    // must not be empty
  hide: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  matrix?: [number, number, number, number, number, number]; // [1,0,0,1,x,y]
}
```

### text

```json
{"zIndex":2,"layer":"","origin":2,"text":"Power","fontSize":16,"color":"#000000","rotation":0,"fontFamily":"SimSun","hide":false,"bold":false,"italic":false,"underline":false,"matrix":[1,0,0,1,100,100]}
```

Optional: `groupUuid`, `pin` (pin to an attribute; the value is the attribute uuid), `dockDir`
(1 bottom / 2 top / 3 right / 4 left).

### symbol-attr (symbol attribute in a page document)

On top of the text keys above:

- No `matrix`; use `x` and `y` instead (numbers, px).
- Required: `attrUuid` (string), `display` (boolean), `show` (boolean), `o` (number, ordering),
  `parentUuid` (uuid of the owning symbol), `text`.
- Optional:
  - `src`: attribute source, number; validation only allows `20064`, `20191`, `20190`, `20195`.
  - `ss`: sub-src, number.
  - `sa`: sub-attrUuid, number.
  - `pin`, `dockDir`.

```json
{"zIndex":3,"layer":"","origin":2,"text":"K1","fontSize":12,"color":"#000000","rotation":0,"fontFamily":"SimSun","hide":false,"bold":false,"italic":false,"underline":false,"attrUuid":"20010","display":true,"show":true,"o":1,"x":120,"y":90,"parentUuid":"9a8b7c6d"}
```

> Attribute ids with a subscript (for example part number `20100_1`) are written in the format as
> `"attrUuid":"20100 1"` — the underscore becomes a space, meaning the part number on the first row.

### project-attr / page-attr

Text keys + `attrUuid: string` + `src: string`, positioned with `matrix`.

- `page-attr` optionally takes `sa: number`.
- Example: `{"...text keys":"...","attrUuid":"25020","src":"page","matrix":[1,0,0,1,400,40]}`

### connection-point-attr

Text keys + `parentUuid` + `attrUuid` + `display: boolean` + `o: number`, positioned with
`x, y`, **no `matrix`**.

### ph (placeholder in tables/pages)

Text keys + `attrUuid: string` + `src: string`, positioned with `x, y`, no `matrix`.

- When `src === "20087"`, `ss` (a number) is required.
- Optional: `sa`, `targetUuid` (when `targetUuid` is present, `parentUuid` is also required).

## Shape Types

### rect

```ts
{
  zIndex: number;
  strokeWidth: number | null;
  strokeStyle: 0|1|2|3|null;
  color: string | null;
  hide: boolean | null;
  fill: 0..7;
  rotation: number;                                   // degrees
  matrix: [number,number,number,number,number,number]; // [w,0,0,h,x,y]
  rounded: boolean;
  radius: number;                                     // px
  layer: string;
}
```

Unit-square transform: `matrix` maps `(0,0)` to the top-left corner and `(1,1)` to the bottom-right corner.
So "left x, top y, width w, height h" is written as `[w, 0, 0, h, x, y]`.

`matrix` **already includes rotation**; `rotation` is just a redundant record of the same angle and must
agree with the matrix. For a rotation of θ degrees around the top-left corner,
`matrix = [w·cosθ, w·sinθ, -h·sinθ, h·cosθ, x, y]`, with `rotation = θ` at the same time.
(y points down, so positive angles look clockwise.)

### line

```ts
{
  zIndex: number;
  strokeWidth: number | null;
  strokeStyle: 0|1|2|3|null;
  color: string | null;
  hide: boolean | null;
  points: number[];   // [x1,y1,x2,y2,...]
  layer: string;
}
```

No `fill`.

### polyline

Adds `fill` and `closed: boolean` on top of line:

```json
{"zIndex":5,"strokeWidth":1,"strokeStyle":0,"color":"#000000","hide":false,"fill":0,"layer":"","closed":false,"points":[100,100,180,160,260,100]}
```

### circle

```ts
{
  zIndex: number; layer: string;
  strokeWidth: number | null; strokeStyle: 0|1|2|3|null;
  color: string | null; hide: boolean | null; fill: 0..7;
  cx: number; cy: number; r: number; // r > 0
}
```

### ellipse

On top of circle's style keys: `cx, cy, rx, ry, rotation`; `rx > 0`, `ry > 0`, no `r`.

### arc

```ts
{
  zIndex: number; layer: string;
  strokeWidth: number | null; strokeStyle: 0|1|2|3|null;
  color: string | null; hide: boolean | null;
  cx: number; cy: number; r: number;
  startAngle: number; // radians
  endAngle: number;   // radians
  sweep: 0 | 1;       // 0 clockwise, 1 counter-clockwise (opposite of SVG)
}
```

No `fill`. Angles are computed in the y-down canvas coordinate system: `0` points right, `π/2` points down.

### bezier

```ts
{
  zIndex: number; layer: string;
  strokeWidth: number | null; strokeStyle: 0|1|2|3|null;
  color: string | null; hide: boolean | null;
  d: string; // SVG path
}
```

No `fill`.

### image

```ts
{
  zIndex: number;
  matrix: [number,number,number,number,number,number]; // unit-square transform
  rotation: number;
  content: string;   // non-empty, image content/address
  hide: boolean;
  filename: string;
  layer: string;
}
```

## Symbols and Connection Points

### symbol (symbol placement on a page)

```ts
{
  zIndex: number;
  code: number;             // reference designator / number
  special?: string;         // special symbol name
  logic: object;            // logic, at least {}
  x: number; y: number;     // placement point
  srcUuid: string;          // symbol uuid in the project
  srcVariantUuid: string;   // symbol variant uuid in the project
}
```

When drawing, if there is no real symbol data, do not write a symbol; use basic primitives instead.

### connection-point

```ts
{
  zIndex: number;
  x: number; y: number;
  code: number;
  direction: 0 | 1 | 2 | 3; // 0 up, 1 right, 2 down, 3 left
}
```

### group / grouping

A group itself is a special primitive line whose inner layer is an empty object:

```
{"type":"group","ticket":6,"uuid":"555p1g5z","client":"..."}||{}
```

Member primitives write `"groupUuid":"555p1g5z"`. `groupUuid` must be 8 characters.
For nested groups, the inner layer is written as `{"groupUuid":"<outer group id>"}`.

## Dimensions

All three carry `isSizeAuto: boolean` and `textData` (a complete text object, see `text`).

### dimension-length

```ts
{
  zIndex: number;
  x1: number; y1: number; // first point
  x2: number; y2: number; // second point
  x3: number; y3: number; // position the dimension line passes through
  direction: 'x' | 'y' | 'xy';
  isSizeAuto: boolean;
  textData: <text>;
}
```

### dimension-angle

```ts
{
  zIndex: number;
  x1: number; y1: number; // a point on one edge
  x2: number; y2: number; // a point on the other edge
  angleX: number; angleY: number; // vertex
  isSizeAuto: boolean;
  textData: <text>;
}
```

### dimension-radius

```ts
{
  zIndex: number;
  x1: number; y1: number; // arrow position
  x2: number; y2: number; // tail point
  isSizeAuto: boolean;
  textData: <text>;
}
```

## Others

### report (embedded report)

```ts
{
  zIndex: number;
  srcUuid: string;
  x: number; y: number;
  device: string; trade: string; sp: string;
  self: boolean; creator: string; createdAt: string;
  t: 9 | 14 | 17 | 19 | 29 | 30; // report type
  curP: 0 | 2;                   // whether the current page is checked
  sId?: string;
}
```

### plot-frame

```json
{"srcUuid":"<plot frame uuid>"}
```

### macro-attr (macro attribute)

```json
{"text":"attribute value"}
```
