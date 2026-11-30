# Complete Examples

Each line below is a real line from a file; the outer and inner layers are joined by `||`.

## 1. Minimal Page Document

Draw a rectangle, a line, a circle, and a piece of text.

```
{"type":"DOCHEAD"}||{"docType":"PAGE","client":"agent001","uuid":"page0001"}
{"type":"META","ticket":1,"uuid":"META","client":"agent001"}||{"name":"Minimal Example","pageType":1,"description":"","structureValue":{}}
{"type":"rect","ticket":2,"uuid":"rect0001","client":"agent001"}||{"zIndex":1,"strokeWidth":2,"strokeStyle":0,"color":"#000000","hide":false,"fill":0,"rotation":0,"matrix":[200,0,0,100,100,120],"rounded":false,"radius":0,"layer":""}
{"type":"line","ticket":3,"uuid":"line0001","client":"agent001"}||{"zIndex":2,"strokeWidth":1,"strokeStyle":0,"color":"#000000","hide":false,"points":[300,170,460,170],"layer":""}
{"type":"circle","ticket":4,"uuid":"circ0001","client":"agent001"}||{"zIndex":3,"layer":"","strokeWidth":1,"strokeStyle":0,"color":"#000000","hide":false,"fill":0,"cx":500,"cy":170,"r":40}
{"type":"text","ticket":5,"uuid":"text0001","client":"agent001"}||{"zIndex":4,"layer":"","origin":4,"text":"ECAD","fontSize":18,"color":"#000000","rotation":0,"fontFamily":"SimSun","hide":false,"bold":false,"italic":false,"underline":false,"matrix":[1,0,0,1,200,170]}
```

- The rectangle's top-left corner is `(100,120)`, width 200, height 100 → `matrix: [200,0,0,100,100,120]`.
- For the text, `origin:4` anchors at the exact center, and `(200,170)` is exactly the rectangle's center.
- `uuid` only needs to be unique within the same document; readable ids are used here.

## 2. Symbol Variant (VARIANT) Document

A symbol's geometry is drawn in a `VARIANT` document; the primitive syntax is identical to a page.

```
{"type":"DOCHEAD"}||{"docType":"VARIANT","client":"agent001","uuid":"symv0001"}
{"type":"META","ticket":1,"uuid":"META","client":"agent001"}||{"name":"Variant a"}
{"type":"rect","ticket":2,"uuid":"symrect1","client":"agent001"}||{"zIndex":1,"strokeWidth":1,"strokeStyle":0,"color":"#000000","hide":false,"fill":0,"rotation":0,"matrix":[80,0,0,60,20,20],"rounded":false,"radius":0,"layer":""}
{"type":"circle","ticket":3,"uuid":"symcirc1","client":"agent001"}||{"zIndex":2,"layer":"","strokeWidth":1,"strokeStyle":0,"color":"#000000","hide":false,"fill":1,"cx":60,"cy":50,"r":10}
{"type":"line","ticket":4,"uuid":"symline1","client":"agent001"}||{"zIndex":3,"strokeWidth":1,"strokeStyle":0,"color":"#000000","hide":false,"points":[0,50,20,50],"layer":""}
{"type":"connection-point","ticket":5,"uuid":"symcp001","client":"agent001"}||{"zIndex":4,"direction":3,"code":1,"x":0,"y":50}
```

`direction:3` means the connection point faces left. Symbol attributes use `symbol-attr`, which has no
`matrix` and is positioned with `x,y`, and must carry `parentUuid` (the uuid of the owning symbol / variant).

## 3. Macro Attributes

```
{"type":"DOCHEAD"}||{"docType":"MACRO-VARIANT","client":"agent001","uuid":"macro001"}
{"type":"macro-attr","ticket":1,"uuid":"11002","client":"agent001"}||{"text":"1758076899868"}
{"type":"macro-attr","ticket":2,"uuid":"11020","client":"agent001"}||{"text":"e01927879b134e3d8e3555bdba6c7465"}
{"type":"macro-attr","ticket":3,"uuid":"23004","client":"agent001"}||{"text":"Macro description"}
```

Common macro attribute ids: `11002` creation time, `11020` creator, `23004` description, `70000` symbol library configuration.

## 4. Scene JSON Recipes

When generating with the script you can write shorthand directly. All of the following snippets can go
into `atoms`:

```json
{"type":"rect", "x":100, "y":120, "w":200, "h":100, "strokeWidth":2, "fill":1, "color":"#1f4e79"}
{"type":"rect", "x":100, "y":300, "w":120, "h":60, "rotation":30}
{"type":"line", "points":[300,170,460,170], "strokeStyle":1}
{"type":"polyline", "points":[0,0,40,-20,80,0], "closed":false}
{"type":"circle", "cx":500, "cy":170, "r":40, "fill":0}
{"type":"ellipse", "cx":500, "cy":300, "rx":60, "ry":30, "rotation":0}
{"type":"arc", "cx":300, "cy":300, "r":50, "startAngle":0, "endAngle":1.5707963, "sweep":0}
{"type":"bezier", "d":"M 100 500 C 150 450, 250 550, 300 500"}
{"type":"text", "x":100, "y":100, "text":"Title", "fontSize":20, "bold":true}
{"type":"text", "x":500, "y":170, "text":"Center", "origin":4}
{"type":"dimension-length", "x1":100, "y1":400, "x2":500, "y2":400, "x3":100, "y3":430, "direction":"x"}
{"type":"connection-point", "x":0, "y":50, "code":1, "direction":3}
{"type":"group", "id":"grp00001"}
```

Add `"groupUuid":"grp00001"` to group members. Note that the `id` of a `group` is the outer uuid and must
be 8 characters.

## 5. Drawing Workflow

1. **Pick the canvas**: choose `PAGE` (page) or `VARIANT` (symbol). A4 landscape is about 1169×827 px.
2. **Decide coordinates**: design in mm, then multiply by 3.937 to get px; note that y points down.
3. **Choose primitives**: draw directly whenever possible instead of placing a `symbol` (a symbol needs real
   symbol data that exists in the project).
4. **Write the scene JSON** and generate with the script:

   ```bash
   node scripts/ecad-page.mjs scene.json > page.txt
   ```

5. **Validate**:

   ```bash
   node scripts/ecad-page.mjs --check page.txt
   ```

6. **Confirm**: tickets increase, DOCHEAD is the first line, every primitive has all its keys, and
   coordinates are within the page.

## 6. Viewing It Inside a Project

- Existing project: merge the generated lines into that page's canvas text (the complete content returned by
  `getCanvasStr()` and accepted by `setCanvasStr()`, keeping DOCHEAD consistent), or import it through the
  write API provided by ecad.
- Export/import: `project-source.txt` is simply multiple documents' logs concatenated; `.epz` is a zip
  containing `ecad.json` + `project-source.txt`. When replacing only one page, keep DOCHEAD and the page
  uuid unchanged.
- Standalone preview: the easiest approach is to generate the same data with the generation script, then
  hand it to the editor to load.
