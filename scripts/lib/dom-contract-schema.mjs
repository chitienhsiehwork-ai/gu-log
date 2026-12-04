// rendered adapter DOM contract 的小型 schema 語言：用 node()/child()/optional()/repeated()
// 描述一個元件 render 出來的固定階層，assertNode() 逐層比對 tag、class、屬性與直接子節點。
// 各元件的實際 schema 在 post-markdown-dom-contract.mjs。

export const NON_EMPTY = Symbol('non-empty');
export const NUMBER = Symbol('number');

export function fail(sourceName, message) {
  throw new Error(`${sourceName}: rendered adapter DOM contract violation: ${message}`);
}

function normalizeClasses(node) {
  const value = node.properties?.className ?? [];
  const classes = Array.isArray(value) ? value : String(value).split(/\s+/);
  return classes.filter(Boolean).sort();
}

export function describe(node) {
  if (node?.type !== 'element') return node?.type ?? 'missing node';
  const classes = normalizeClasses(node);
  return `<${node.tagName}${classes.length > 0 ? `.${classes.join('.')}` : ''}>`;
}

export function elementChildren(node) {
  return (node.children ?? []).filter((child) => child.type === 'element');
}

export function singleReference(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length === 1 && typeof value[0] === 'string') {
    return value[0];
  }
  return null;
}

function valueMatches(value, expected) {
  if (expected === NON_EMPTY) {
    return (
      (typeof value === 'string' && value.length > 0) ||
      (Array.isArray(value) &&
        value.length > 0 &&
        value.every((part) => typeof part === 'string' && part.length > 0))
    );
  }
  if (expected === NUMBER) {
    return (
      (typeof value === 'number' && Number.isFinite(value)) ||
      (typeof value === 'string' && value.length > 0 && Number.isFinite(Number(value)))
    );
  }
  if (Array.isArray(expected)) return expected.includes(value);
  return value === expected;
}

export function attrs(required = {}, optional = {}) {
  return { required, optional };
}

export function node(tagName, classes = [], options = {}) {
  return {
    tagName,
    classes: Array.isArray(classes[0]) ? classes : [classes],
    attributes: options.attributes ?? attrs(),
    children: options.children ?? [],
    opaque: options.opaque ?? false,
    text:
      options.text ??
      (options.children === undefined &&
      ['button', 'figcaption', 'p', 'span', 'strong'].includes(tagName)
        ? 'any'
        : 'whitespace'),
    check: options.check,
  };
}

export function child(schema, options = {}) {
  return {
    schema,
    min: options.min ?? 1,
    max: options.max ?? 1,
  };
}

export function optional(schema) {
  return child(schema, { min: 0, max: 1 });
}

export function repeated(schema, min, max = Number.POSITIVE_INFINITY) {
  return child(schema, { min, max });
}

export function hasIdentity(candidate, schema) {
  if (candidate?.type !== 'element' || candidate.tagName !== schema.tagName) return false;
  const actual = JSON.stringify(normalizeClasses(candidate));
  return schema.classes.some((expected) => JSON.stringify([...expected].sort()) === actual);
}

function assertAttributes(candidate, schema, sourceName) {
  const actual = Object.entries(candidate.properties ?? {}).filter(
    ([name]) => name !== 'className' && !/^dataAstro/i.test(name)
  );
  const allowed = { ...schema.attributes.required, ...schema.attributes.optional };

  for (const [name] of actual) {
    if (!Object.hasOwn(allowed, name)) {
      fail(sourceName, `${describe(candidate)} has unknown attribute ${name}`);
    }
  }

  for (const [name, expected] of Object.entries(schema.attributes.required)) {
    if (!Object.hasOwn(candidate.properties ?? {}, name)) {
      fail(sourceName, `${describe(candidate)} is missing required attribute ${name}`);
    }
    const actualValue = candidate.properties[name];
    if (!valueMatches(actualValue, expected)) {
      fail(sourceName, `${describe(candidate)} has invalid ${name}=${JSON.stringify(actualValue)}`);
    }
  }

  for (const [name, expected] of Object.entries(schema.attributes.optional)) {
    if (
      Object.hasOwn(candidate.properties ?? {}, name) &&
      !valueMatches(candidate.properties[name], expected)
    ) {
      fail(
        sourceName,
        `${describe(candidate)} has invalid ${name}=${JSON.stringify(candidate.properties[name])}`
      );
    }
  }
}

export function assertNode(candidate, schema, sourceName, path) {
  if (!hasIdentity(candidate, schema)) {
    fail(
      sourceName,
      `${path} expected <${schema.tagName}> with class ${schema.classes
        .map((classes) => classes.join(' '))
        .join(' or ')}, got ${describe(candidate)}`
    );
  }

  assertAttributes(candidate, schema, sourceName);
  if (!schema.opaque) {
    const directText = (candidate.children ?? [])
      .filter((child) => child.type === 'text')
      .map((child) => child.value)
      .join('');
    if (schema.text === 'whitespace' && directText.trim().length > 0) {
      fail(sourceName, `${path} has unknown direct text ${JSON.stringify(directText.trim())}`);
    }
    assertChildSequence(candidate, schema.children, sourceName, path);
  }
  schema.check?.(candidate, sourceName);
}

function assertChildSequence(parent, sequence, sourceName, path) {
  const actual = elementChildren(parent);
  let index = 0;

  for (const entry of sequence) {
    let count = 0;
    while (index < actual.length && count < entry.max && hasIdentity(actual[index], entry.schema)) {
      assertNode(actual[index], entry.schema, sourceName, `${path}/${describe(actual[index])}`);
      index += 1;
      count += 1;
    }
    if (count < entry.min) {
      fail(
        sourceName,
        `${path} expected ${entry.min === entry.max ? entry.min : `at least ${entry.min}`} direct ${
          entry.schema.tagName
        }.${entry.schema.classes[0].join('.')}`
      );
    }
  }

  if (index !== actual.length) {
    fail(sourceName, `${path} has unknown direct child ${describe(actual[index])}`);
  }
}
