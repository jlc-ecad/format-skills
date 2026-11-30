#!/usr/bin/env node
/**
 * ecad-page.mjs
 *
 * Generate / validate the ecad document format (an incremental log where each line is
 * `{outer JSON}||{inner JSON}`). No external dependencies; run it directly with Node.
 *
 * Usage:
 *   node ecad-page.mjs --demo                 # print a demo page
 *   node ecad-page.mjs scene.json > page.txt  # generate from a scene JSON
 *   node ecad-page.mjs --check page.txt       # validate a format text file
 *
 * Scene JSON:
 * {
 *   "docType": "PAGE",
 *   "docUuid": "a1b2c3d4",
 *   "client": "agent001",
 *   "layer": "",                       // optional default layer
 *   "meta": { "name": "page name", "pageType": 1, "description": "", "structureValue": {} },
 *   "atoms": [
 *     { "type": "rect", "x": 80, "y": 180, "w": 170, "h": 90 },
 *     { "type": "text", "x": 165, "y": 225, "text": "Power", "origin": 4 },
 *     { "type": "circle", "cx": 300, "cy": 225, "r": 30, "fill": 0 },
 *     { "type": "connection-point", "x": 300, "y": 225, "code": 1, "direction": 1 }
 *   ]
 * }
 *
 * Advanced usage: { "type": "...", "data": { ...complete inner layer... } } is passed through
 * as-is (zIndex is filled in automatically).
 */

import fs from 'node:fs';

const SEP = '||';

// ---------------------------------------------------------------- Basic helpers

function id8() {
  const chars = '0123456789abcdefghijklmnopqrstuvwxyz';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function num(value, fallback) {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    throw new Error('missing numeric field');
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`not a valid number: ${JSON.stringify(value)}`);
  }
  return value;
}

function str(value, fallback) {
  if (value === undefined || value === null) {
    if (fallback !== undefined) return fallback;
    throw new Error('missing string field');
  }
  return String(value);
}

// Style fields may explicitly be null, meaning "follow the layer"
function styleNum(value, fallback) {
  return value === null ? null : num(value, fallback);
}

function styleStr(value, fallback) {
  return value === null ? null : str(value, fallback);
}

function styleBool(value, fallback) {
  if (value === null) return null;
  return value === undefined ? fallback : Boolean(value);
}

function checkPoints(points) {
  if (!Array.isArray(points) || points.length % 2 !== 0) {
    throw new Error(
      `points must be an even number of numbers: [x1,y1,x2,y2,...], got ${JSON.stringify(points)}`,
    );
  }
  return points.map((n) => num(n));
}

function checkMatrix(matrix) {
  if (!Array.isArray(matrix) || matrix.length !== 6) {
    throw new Error(
      `matrix must be 6 numbers: [a,b,c,d,tx,ty], got ${JSON.stringify(matrix)}`,
    );
  }
  return matrix.map((n) => num(n));
}

// ---------------------------------------------------------------- Primitive builders

function textCore(a, zIndex, layer, withMatrix) {
  const core = {
    zIndex,
    layer,
    origin: num(a.origin, 2),
    text: a.text === undefined ? '' : String(a.text),
    fontSize: num(a.fontSize, 14),
    color: styleStr(a.color, '#000000'),
    rotation: num(a.rotation, 0),
    fontFamily: str(a.fontFamily, 'SimSun'),
    hide: styleBool(a.hide, false),
    bold: a.bold === undefined ? false : Boolean(a.bold),
    italic: a.italic === undefined ? false : Boolean(a.italic),
    underline: a.underline === undefined ? false : Boolean(a.underline),
  };

  if (withMatrix) {
    core.matrix = a.matrix
      ? checkMatrix(a.matrix)
      : [1, 0, 0, 1, num(a.x, 0), num(a.y, 0)];
  }

  return core;
}

const builders = {
  rect(a, zIndex, layer) {
    const rotation = num(a.rotation, 0);
    let matrix;

    if (a.matrix) {
      matrix = checkMatrix(a.matrix);
    } else {
      const w = num(a.w);
      const h = num(a.h);
      const x = num(a.x);
      const y = num(a.y);
      // matrix already includes rotation; rotation is just a redundant record of the same angle
      const rad = (rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      matrix = [w * cos, w * sin, -h * sin, h * cos, x, y];
    }

    return {
      zIndex,
      strokeWidth: styleNum(a.strokeWidth, 1),
      strokeStyle: styleNum(a.strokeStyle, 0),
      color: styleStr(a.color, '#000000'),
      hide: styleBool(a.hide, false),
      fill: styleNum(a.fill, 0),
      rotation,
      matrix,
      rounded: a.rounded === undefined ? false : Boolean(a.rounded),
      radius: num(a.radius, 0),
      layer,
    };
  },

  line(a, zIndex, layer) {
    return {
      zIndex,
      strokeWidth: styleNum(a.strokeWidth, 1),
      strokeStyle: styleNum(a.strokeStyle, 0),
      color: styleStr(a.color, '#000000'),
      hide: styleBool(a.hide, false),
      points: checkPoints(a.points),
      layer,
    };
  },

  polyline(a, zIndex, layer) {
    return {
      zIndex,
      strokeWidth: styleNum(a.strokeWidth, 1),
      strokeStyle: styleNum(a.strokeStyle, 0),
      color: styleStr(a.color, '#000000'),
      hide: styleBool(a.hide, false),
      fill: styleNum(a.fill, 0),
      layer,
      closed: a.closed === undefined ? false : Boolean(a.closed),
      points: checkPoints(a.points),
    };
  },

  circle(a, zIndex, layer) {
    return {
      zIndex,
      layer,
      strokeWidth: styleNum(a.strokeWidth, 1),
      strokeStyle: styleNum(a.strokeStyle, 0),
      color: styleStr(a.color, '#000000'),
      hide: styleBool(a.hide, false),
      fill: styleNum(a.fill, 0),
      cx: num(a.cx, 0),
      cy: num(a.cy, 0),
      r: num(a.r),
    };
  },

  ellipse(a, zIndex, layer) {
    return {
      zIndex,
      layer,
      strokeWidth: styleNum(a.strokeWidth, 1),
      strokeStyle: styleNum(a.strokeStyle, 0),
      color: styleStr(a.color, '#000000'),
      hide: styleBool(a.hide, false),
      fill: styleNum(a.fill, 0),
      rotation: num(a.rotation, 0),
      cx: num(a.cx, 0),
      cy: num(a.cy, 0),
      rx: num(a.rx),
      ry: num(a.ry),
    };
  },

  arc(a, zIndex, layer) {
    return {
      zIndex,
      layer,
      strokeWidth: styleNum(a.strokeWidth, 1),
      strokeStyle: styleNum(a.strokeStyle, 0),
      color: styleStr(a.color, '#000000'),
      hide: styleBool(a.hide, false),
      cx: num(a.cx, 0),
      cy: num(a.cy, 0),
      startAngle: num(a.startAngle, 0),
      endAngle: num(a.endAngle, 0),
      sweep: num(a.sweep, 0),
      r: num(a.r),
    };
  },

  bezier(a, zIndex, layer) {
    return {
      zIndex,
      layer,
      strokeWidth: styleNum(a.strokeWidth, 1),
      strokeStyle: styleNum(a.strokeStyle, 0),
      color: styleStr(a.color, '#000000'),
      hide: styleBool(a.hide, false),
      d: str(a.d),
    };
  },

  image(a, zIndex, layer) {
    return {
      zIndex,
      matrix: checkMatrix(a.matrix),
      rotation: num(a.rotation, 0),
      content: str(a.content),
      hide: styleBool(a.hide, false),
      filename: str(a.filename, 'image.png'),
      layer,
    };
  },

  text(a, zIndex, layer) {
    return textCore(a, zIndex, layer, true);
  },

  'connection-point'(a, zIndex) {
    return {
      zIndex,
      direction: num(a.direction, 2),
      code: num(a.code, 0),
      x: num(a.x, 0),
      y: num(a.y, 0),
    };
  },

  symbol(a, zIndex) {
    return {
      zIndex,
      code: num(a.code, 0),
      logic: a.logic && typeof a.logic === 'object' ? a.logic : {},
      srcUuid: str(a.srcUuid, ''),
      srcVariantUuid: str(a.srcVariantUuid, ''),
      x: num(a.x, 0),
      y: num(a.y, 0),
    };
  },

  group(a) {
    return a.groupUuid ? { groupUuid: String(a.groupUuid) } : {};
  },

  'macro-attr'(a) {
    return { text: str(a.text, '') };
  },

  'plot-frame'(a) {
    return { srcUuid: str(a.srcUuid, '') };
  },

  'symbol-attr'(a, zIndex, layer) {
    return {
      ...textCore(a, zIndex, layer, false),
      attrUuid: str(a.attrUuid, ''),
      display: a.display === undefined ? true : Boolean(a.display),
      show: a.show === undefined ? true : Boolean(a.show),
      o: num(a.o, 1),
      x: num(a.x, 0),
      y: num(a.y, 0),
      parentUuid: str(a.parentUuid, ''),
      ...(a.src !== undefined ? { src: num(a.src) } : {}),
      ...(a.ss !== undefined ? { ss: num(a.ss) } : {}),
      ...(a.sa !== undefined ? { sa: num(a.sa) } : {}),
    };
  },

  'project-attr'(a, zIndex, layer) {
    return {
      ...textCore(a, zIndex, layer, true),
      attrUuid: str(a.attrUuid, ''),
      src: str(a.src, 'project'),
    };
  },

  'page-attr'(a, zIndex, layer) {
    return {
      ...textCore(a, zIndex, layer, true),
      attrUuid: str(a.attrUuid, ''),
      src: str(a.src, 'page'),
      ...(a.sa !== undefined ? { sa: num(a.sa) } : {}),
    };
  },

  'connection-point-attr'(a, zIndex, layer) {
    return {
      ...textCore(a, zIndex, layer, false),
      parentUuid: str(a.parentUuid, ''),
      attrUuid: str(a.attrUuid, ''),
      display: a.display === undefined ? true : Boolean(a.display),
      o: num(a.o, 1),
      x: num(a.x, 0),
      y: num(a.y, 0),
    };
  },

  ph(a, zIndex, layer) {
    return {
      ...textCore(a, zIndex, layer, false),
      attrUuid: str(a.attrUuid, ''),
      src: str(a.src, ''),
      x: num(a.x, 0),
      y: num(a.y, 0),
      ...(a.ss !== undefined ? { ss: num(a.ss) } : {}),
      ...(a.sa !== undefined ? { sa: num(a.sa) } : {}),
    };
  },

  'dimension-length'(a, zIndex, layer) {
    return {
      zIndex,
      x1: num(a.x1, 0),
      y1: num(a.y1, 0),
      x2: num(a.x2, 0),
      y2: num(a.y2, 0),
      x3: num(a.x3, 0),
      y3: num(a.y3, 0),
      direction: str(a.direction, 'x'),
      isSizeAuto: a.isSizeAuto === undefined ? true : Boolean(a.isSizeAuto),
      textData: textCore(
        {
          ...(a.textData || {}),
          x: a.x3,
          y: a.y3,
          text: (a.textData && a.textData.text) || '0',
        },
        zIndex,
        layer,
        true,
      ),
    };
  },

  'dimension-angle'(a, zIndex, layer) {
    return {
      zIndex,
      x1: num(a.x1, 0),
      y1: num(a.y1, 0),
      x2: num(a.x2, 0),
      y2: num(a.y2, 0),
      angleX: num(a.angleX, 0),
      angleY: num(a.angleY, 0),
      isSizeAuto: a.isSizeAuto === undefined ? true : Boolean(a.isSizeAuto),
      textData: textCore(
        {
          ...(a.textData || {}),
          x: a.angleX,
          y: a.angleY,
          text: (a.textData && a.textData.text) || '0',
        },
        zIndex,
        layer,
        true,
      ),
    };
  },

  'dimension-radius'(a, zIndex, layer) {
    return {
      zIndex,
      x1: num(a.x1, 0),
      y1: num(a.y1, 0),
      x2: num(a.x2, 0),
      y2: num(a.y2, 0),
      isSizeAuto: a.isSizeAuto === undefined ? true : Boolean(a.isSizeAuto),
      textData: textCore(
        {
          ...(a.textData || {}),
          x: a.x2,
          y: a.y2,
          text: (a.textData && a.textData.text) || '0',
        },
        zIndex,
        layer,
        true,
      ),
    };
  },
};

// ---------------------------------------------------------------- Generation

function line(outer, inner) {
  return JSON.stringify(outer) + SEP + JSON.stringify(inner);
}

function buildInner(atom, zIndex, layer) {
  if (atom.data !== undefined) {
    if (!atom.data || typeof atom.data !== 'object') {
      throw new Error(`data must be an object: ${atom.type}`);
    }
    return atom.data.zIndex === undefined ? { zIndex, ...atom.data } : atom.data;
  }

  const builder = builders[atom.type];
  if (!builder) {
    throw new Error(
      `unsupported primitive type: ${atom.type} (use data to pass it through)`,
    );
  }
  return builder(atom, zIndex, layer);
}

export function emitDocument(scene) {
  const docType = scene.docType || 'PAGE';
  const client = scene.client || id8();
  const docUuid = scene.docUuid || id8();
  const defaultLayer = scene.layer || '';
  const atoms = Array.isArray(scene.atoms) ? scene.atoms : [];

  const lines = [line({ type: 'DOCHEAD' }, { docType, client, uuid: docUuid })];
  let ticket = 1;

  if (scene.meta) {
    lines.push(
      line({ type: 'META', ticket: ticket++, uuid: 'META', client }, scene.meta),
    );
  }

  atoms.forEach((atom, index) => {
    const zIndex = atom.zIndex === undefined ? index + 1 : num(atom.zIndex);
    const layer = atom.layer === undefined ? defaultLayer : String(atom.layer);
    const uuid = atom.id || atom.uuid || id8();

    const inner = buildInner(atom, zIndex, layer);

    // group does not need zIndex; other primitives use zIndex to control stacking order
    const outer = { type: atom.type, ticket: ticket++, uuid, client };
    lines.push(line(outer, inner));
  });

  return lines.join('\n');
}

// ---------------------------------------------------------------- Validation

const TEXT_KEYS = [
  'zIndex',
  'layer',
  'origin',
  'fontSize',
  'color',
  'rotation',
  'fontFamily',
  'hide',
  'bold',
  'italic',
  'underline',
];

const REQUIRED = {
  rect: [
    'zIndex',
    'strokeWidth',
    'strokeStyle',
    'color',
    'hide',
    'fill',
    'rotation',
    'matrix',
    'rounded',
    'radius',
    'layer',
  ],
  line: ['zIndex', 'strokeWidth', 'strokeStyle', 'color', 'hide', 'points', 'layer'],
  polyline: [
    'zIndex',
    'strokeWidth',
    'strokeStyle',
    'color',
    'hide',
    'fill',
    'closed',
    'points',
    'layer',
  ],
  circle: [
    'zIndex',
    'layer',
    'strokeWidth',
    'strokeStyle',
    'color',
    'hide',
    'fill',
    'cx',
    'cy',
    'r',
  ],
  ellipse: [
    'zIndex',
    'layer',
    'strokeWidth',
    'strokeStyle',
    'color',
    'hide',
    'fill',
    'rotation',
    'cx',
    'cy',
    'rx',
    'ry',
  ],
  arc: [
    'zIndex',
    'layer',
    'strokeWidth',
    'strokeStyle',
    'color',
    'hide',
    'cx',
    'cy',
    'startAngle',
    'endAngle',
    'sweep',
    'r',
  ],
  bezier: ['zIndex', 'layer', 'strokeWidth', 'strokeStyle', 'color', 'hide', 'd'],
  image: ['zIndex', 'matrix', 'rotation', 'content', 'hide', 'filename', 'layer'],
  text: [...TEXT_KEYS, 'text', 'matrix'],
  'symbol-attr': [
    ...TEXT_KEYS,
    'attrUuid',
    'display',
    'show',
    'o',
    'x',
    'y',
    'parentUuid',
    'text',
  ],
  'project-attr': [...TEXT_KEYS, 'text', 'matrix', 'attrUuid', 'src'],
  'page-attr': [...TEXT_KEYS, 'text', 'matrix', 'attrUuid', 'src'],
  'connection-point-attr': [
    ...TEXT_KEYS,
    'text',
    'parentUuid',
    'attrUuid',
    'display',
    'o',
    'x',
    'y',
  ],
  ph: [...TEXT_KEYS, 'text', 'attrUuid', 'src', 'x', 'y'],
  group: [],
  symbol: ['zIndex', 'code', 'logic', 'srcUuid', 'srcVariantUuid', 'x', 'y'],
  'connection-point': ['zIndex', 'direction', 'code', 'x', 'y'],
  'dimension-length': [
    'zIndex',
    'x1',
    'y1',
    'x2',
    'y2',
    'x3',
    'y3',
    'direction',
    'isSizeAuto',
    'textData',
  ],
  'dimension-angle': [
    'zIndex',
    'x1',
    'y1',
    'x2',
    'y2',
    'angleX',
    'angleY',
    'isSizeAuto',
    'textData',
  ],
  'dimension-radius': ['zIndex', 'x1', 'y1', 'x2', 'y2', 'isSizeAuto', 'textData'],
  'plot-frame': ['srcUuid'],
  'macro-attr': ['text'],
  META: ['name', 'pageType'],
};

const NO_FILL = new Set(['line', 'arc', 'bezier']);

function inspectDocHead(inner, report) {
  if (!inner || typeof inner !== 'object') {
    report.errors.push('DOCHEAD inner layer is not an object');
    return null;
  }
  if (!inner.docType) report.errors.push('DOCHEAD is missing docType');
  if (!inner.uuid) report.errors.push('DOCHEAD is missing uuid');
  return { uuid: inner.uuid || null, docType: inner.docType };
}

function verifyInner(type, inner, report) {
  const required = REQUIRED[type];
  if (required === undefined) {
    report.warnings.push(`unknown primitive type ${type}, skipping field check`);
    return;
  }

  for (const key of required) {
    if (!(key in inner)) report.errors.push(`${type} is missing field ${key}`);
  }

  if (NO_FILL.has(type) && 'fill' in inner) {
    report.errors.push(`${type} should not have fill`);
  }

  if ('matrix' in inner && (!Array.isArray(inner.matrix) || inner.matrix.length !== 6)) {
    report.errors.push(`${type} matrix must be 6 numbers`);
  }

  if ('points' in inner && (!Array.isArray(inner.points) || inner.points.length % 2)) {
    report.errors.push(`${type} points must be an even number of numbers`);
  }

  if ('groupUuid' in inner && String(inner.groupUuid).length !== 8) {
    report.errors.push(`${type} groupUuid must be 8 characters`);
  }

  if (type === 'circle' && !(inner.r > 0)) report.errors.push('circle r must be > 0');
  if (type === 'arc' && !(inner.r > 0)) report.errors.push('arc r must be > 0');
  if (type === 'ellipse' && (!(inner.rx > 0) || !(inner.ry > 0))) {
    report.errors.push('ellipse rx/ry must be > 0');
  }
}

export function checkText(text) {
  const report = { lines: 0, errors: [], warnings: [] };
  const docIds = new Map(); // docUuid -> { ticket, ids }
  let currentDoc = null;
  let currentDocType = null;

  text.split(/\r?\n/).forEach((raw, index) => {
    const lineNo = index + 1;
    if (!raw.trim()) return;

    const sepIndex = raw.indexOf(SEP);
    if (sepIndex < 0) {
      report.errors.push(`line ${lineNo} has no ${SEP} separator`);
      return;
    }

    report.lines += 1;

    const outerStr = raw.slice(0, sepIndex);
    const innerStr = raw.slice(sepIndex + SEP.length);

    let outer;
    try {
      outer = JSON.parse(outerStr);
    } catch {
      report.errors.push(`line ${lineNo} outer layer is not valid JSON`);
      return;
    }

    if (!outer.type) {
      report.errors.push(`line ${lineNo} outer layer is missing type`);
      return;
    }

    if (outer.type === 'DOCHEAD') {
      let inner;
      try {
        inner = JSON.parse(innerStr);
      } catch {
        report.errors.push(`line ${lineNo} DOCHEAD inner layer is not valid JSON`);
        return;
      }
      const head = inspectDocHead(inner, report);
      currentDoc = head && head.uuid;
      currentDocType = head && head.docType;
      if (currentDoc) docIds.set(currentDoc, { ticket: 0, ids: new Set() });
      return;
    }

    if (!currentDoc) {
      report.errors.push(`line ${lineNo} appears before DOCHEAD`);
    }

    let inner;
    try {
      inner = JSON.parse(innerStr);
    } catch {
      report.errors.push(`line ${lineNo} inner layer is not valid JSON`);
      return;
    }

    if (typeof outer.ticket !== 'number') {
      report.errors.push(`line ${lineNo} is missing a numeric ticket`);
    } else if (currentDoc) {
      const doc = docIds.get(currentDoc);
      if (outer.ticket <= doc.ticket) {
        report.errors.push(
          `line ${lineNo} ticket ${outer.ticket} is not increasing (previous ${doc.ticket})`,
        );
      }
      doc.ticket = outer.ticket;
    }

    if (outer.uuid) {
      if (currentDoc) {
        const doc = docIds.get(currentDoc);
        if (doc.ids.has(outer.uuid)) {
          report.warnings.push(
            `line ${lineNo} uuid ${outer.uuid} is duplicated (the later one overrides the earlier one)`,
          );
        }
        doc.ids.add(outer.uuid);
      }
      if (String(outer.uuid).includes('|')) {
        report.errors.push(`line ${lineNo} uuid must not contain |`);
      }
    }

    if (inner === '' || outer.isDelete === true) return;

    if (!inner || typeof inner !== 'object' || Array.isArray(inner)) {
      report.errors.push(`line ${lineNo} inner layer is not an object`);
      return;
    }

    // The inner layer should not repeat uuid / type
    if ('uuid' in inner)
      report.warnings.push(`line ${lineNo} inner layer should not have uuid`);
    if ('type' in inner)
      report.warnings.push(`line ${lineNo} inner layer should not have type`);

    if (outer.type === 'META') {
      if (!('name' in inner)) report.errors.push('META is missing field name');
      if (currentDocType === 'PAGE' && !('pageType' in inner)) {
        report.errors.push('META of PAGE is missing field pageType');
      }
      return;
    }

    verifyInner(outer.type, inner, report);
  });

  return report;
}

// ---------------------------------------------------------------- Demo scene

const DEMO = {
  docType: 'PAGE',
  docUuid: 'demo0001',
  client: 'agent001',
  layer: '',
  meta: {
    name: 'ecad-format demo',
    pageType: 1,
    description: 'Block diagram drawn with basic primitives',
    structureValue: {},
  },
  atoms: [
    { type: 'text', x: 80, y: 70, text: 'ecad drawing demo', fontSize: 22, bold: true },

    { type: 'rect', x: 80, y: 180, w: 170, h: 90, strokeWidth: 2 },
    { type: 'rect', x: 415, y: 180, w: 170, h: 90, strokeWidth: 2 },
    { type: 'rect', x: 750, y: 180, w: 170, h: 90, strokeWidth: 2 },

    { type: 'text', x: 165, y: 225, text: 'Power', origin: 4, fontSize: 18 },
    { type: 'text', x: 500, y: 225, text: 'Controller', origin: 4, fontSize: 18 },
    { type: 'text', x: 835, y: 225, text: 'Load', origin: 4, fontSize: 18 },

    { type: 'line', points: [250, 225, 415, 225] },
    {
      type: 'polyline',
      points: [415, 225, 398, 217, 398, 233, 415, 225],
      closed: true,
      fill: 1,
    },
    { type: 'line', points: [585, 225, 750, 225] },
    {
      type: 'polyline',
      points: [750, 225, 733, 217, 733, 233, 750, 225],
      closed: true,
      fill: 1,
    },

    { type: 'circle', cx: 960, cy: 225, r: 18, fill: 0 },
    { type: 'line', points: [920, 225, 942, 225] },

    {
      type: 'dimension-length',
      x1: 80,
      y1: 340,
      x2: 920,
      y2: 340,
      x3: 80,
      y3: 370,
      direction: 'x',
    },

    {
      type: 'text',
      x: 80,
      y: 440,
      text: 'rect / line / polyline / circle / text / dimension',
      fontSize: 14,
    },
  ],
};

// ---------------------------------------------------------------- CLI

function main(argv) {
  const [command, file] = argv;

  if (command === '--check') {
    if (!file) {
      console.error('Usage: node ecad-page.mjs --check <file>');
      process.exit(2);
    }
    const report = checkText(fs.readFileSync(file, 'utf8'));
    for (const warning of report.warnings) console.warn('WARN  ' + warning);
    for (const error of report.errors) console.error('ERROR ' + error);
    console.log(
      `Check complete: ${report.lines} lines, ${report.errors.length} errors, ${report.warnings.length} warnings`,
    );
    process.exit(report.errors.length ? 1 : 0);
  }

  if (!command || command === '--demo') {
    console.log(emitDocument(DEMO));
    return;
  }

  const scene = JSON.parse(fs.readFileSync(command, 'utf8'));
  console.log(emitDocument(scene));
}

if (process.argv[1] && process.argv[1].endsWith('ecad-page.mjs')) {
  main(process.argv.slice(2));
}

export { DEMO };
