// Effector action parameters (api docs/effectors/action-parameters.md): pure helpers for the
// schema-driven form and the read-only summaries.
//
// A rule action's `params` hold only the values the rule sets, nested as the schema declares
// them (`{on: {repeated: {text: "…"}}}`). Fields are addressed by dotted path
// (`on.repeated.text`), the same paths the operator's `locked` list and the API's 422 field
// errors (`params.on.repeated.text`) use.
import type { FieldErrors } from '@/composables/effectors';
import type {
  EffectorActionParams,
  ParamSchema,
  RuleActionParams,
} from '@/types/effectors';

export type Params = RuleActionParams;

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function split(path: string): string[] {
  return path ? path.split('.') : [];
}

export function joinPath(parent: string, key: string): string {
  return parent ? `${parent}.${key}` : key;
}

/** The value at a dotted path, or undefined. */
export function getPath(
  obj: Record<string, unknown> | null | undefined,
  path: string,
): unknown {
  let cur: unknown = obj ?? undefined;
  for (const k of split(path)) {
    if (!isPlainObject(cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

/** A copy of `obj` with `value` at `path` (parents created as needed). */
export function setPath(obj: Params, path: string, value: unknown): Params {
  const [head, ...rest] = split(path);
  if (head === undefined) return obj;
  if (!rest.length) return { ...obj, [head]: value };
  const child = isPlainObject(obj[head]) ? (obj[head] as Params) : {};
  return { ...obj, [head]: setPath(child, rest.join('.'), value) };
}

/** A copy of `obj` without `path`; parents left empty are removed too. */
export function unsetPath(obj: Params, path: string): Params {
  const [head, ...rest] = split(path);
  if (head === undefined || !(head in obj)) return obj;
  const out = { ...obj };
  if (!rest.length) {
    delete out[head];
    return out;
  }
  if (!isPlainObject(obj[head])) return obj;
  const child = unsetPath(obj[head] as Params, rest.join('.'));
  if (Object.keys(child).length) out[head] = child;
  else delete out[head];
  return out;
}

/** The set values as (path, value) pairs, depth first; arrays are values. */
export function paramLeaves(
  params: Params | null | undefined,
  parent = '',
): { path: string; value: unknown }[] {
  if (!params) return [];
  const out: { path: string; value: unknown }[] = [];
  for (const [k, v] of Object.entries(params)) {
    const path = joinPath(parent, k);
    if (isPlainObject(v)) out.push(...paramLeaves(v, path));
    else out.push({ path, value: v });
  }
  return out;
}

export function countSet(params: Params | null | undefined): number {
  return paramLeaves(params).length;
}

/** A value for display: strings as written, everything else as compact JSON. */
export function formatParamValue(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v === undefined) return '';
  return JSON.stringify(v);
}

/** The schema of the field at `path`, or undefined when the schema has none. */
export function schemaAt(
  schema: ParamSchema | null | undefined,
  path: string,
): ParamSchema | undefined {
  let cur: ParamSchema | undefined = schema ?? undefined;
  for (const k of split(path)) {
    cur = cur?.properties?.[k];
    if (!cur) return undefined;
  }
  return cur;
}

/** Locked by the operator: `*`, the path itself, or one of its parents. */
export function isLocked(
  locked: readonly string[] | null | undefined,
  path: string,
): boolean {
  if (!locked?.length) return false;
  return locked.some(
    (l) => l === '*' || l === path || path.startsWith(`${l}.`),
  );
}

/** The value a field takes when the rule doesn't set it: operator default, else schema's. */
export function defaultFor(
  params: EffectorActionParams | null | undefined,
  path: string,
): unknown {
  const eff = getPath(params?.effectiveDefaults ?? undefined, path);
  if (eff !== undefined) return eff;
  return schemaAt(params?.schema, path)?.default;
}

export function hasParams(params: EffectorActionParams | null | undefined) {
  return (
    !!params?.schema?.properties &&
    !!Object.keys(params.schema.properties).length
  );
}

/** `show_labels` → `Show labels`. */
export function humanize(key: string): string {
  const words = key.replace(/[_-]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

// ── The form's layout ─────────────────────────────────────────────────────────────────

/** The `on.<transition>` convention: one section per transition, in lifecycle order. */
export const TRANSITION_ORDER = [
  'activated',
  'repeated',
  'finished',
  'cleared',
  'occurred',
];

export const TRANSITION_LABELS: Record<string, string> = {
  activated: 'When it activates',
  repeated: 'On each repeat',
  finished: 'On the last repeat',
  cleared: 'When it clears',
  occurred: 'When an event occurs',
};

export interface ParamField {
  path: string;
  key: string;
  schema: ParamSchema;
}

export interface ParamSection {
  /** '' for the root. */
  path: string;
  title: string;
  description?: string;
  /** 0 for the root, 1 for its objects, and so on. */
  depth: number;
  /** One of the `on.<transition>` sections. */
  transition?: string;
  fields: ParamField[];
}

const isObjectSchema = (s: ParamSchema) =>
  s.type === 'object' || (!s.type && !!s.properties);

/**
 * The schema as sections in display order: each object's plain fields, then its nested
 * objects as their own sections. The root `on` object's children are ordered and labelled
 * as transitions.
 */
export function paramSections(
  schema: ParamSchema | null | undefined,
): ParamSection[] {
  const out: ParamSection[] = [];
  if (!schema) return out;
  const walk = (
    s: ParamSchema,
    path: string,
    depth: number,
    title: string,
    transition?: string,
  ) => {
    let entries = Object.entries(s.properties ?? {});
    if (path === 'on') {
      const rank = (k: string) => {
        const i = TRANSITION_ORDER.indexOf(k);
        return i < 0 ? TRANSITION_ORDER.length : i;
      };
      entries = [...entries].sort(
        ([a], [b]) => rank(a) - rank(b) || a.localeCompare(b),
      );
    }
    out.push({
      path,
      title,
      description: s.description,
      depth,
      transition,
      fields: entries
        .filter(([, v]) => !isObjectSchema(v))
        .map(([k, v]) => ({ path: joinPath(path, k), key: k, schema: v })),
    });
    for (const [k, v] of entries) {
      if (!isObjectSchema(v)) continue;
      const childPath = joinPath(path, k);
      const isTransition = path === 'on';
      walk(
        v,
        childPath,
        depth + 1,
        isTransition
          ? (TRANSITION_LABELS[k] ?? v.title ?? humanize(k))
          : (v.title ?? humanize(k)),
        isTransition ? k : undefined,
      );
    }
  };
  walk(schema, '', 0, '');
  return out;
}

// ── Client-side checks (the API checks again on save) ────────────────────────────────

const DEFAULT_MAX_LENGTH = 4096;

/** An error message for a value against its field's schema, or undefined. */
export function checkParamValue(
  schema: ParamSchema,
  value: unknown,
): string | undefined {
  switch (schema.type) {
    case 'string': {
      if (typeof value !== 'string') return 'Must be text.';
      if (schema.enum?.length && !schema.enum.includes(value)) {
        return `Must be one of ${schema.enum.join(', ')}.`;
      }
      const max = schema.maxLength ?? DEFAULT_MAX_LENGTH;
      if (value.length > max) return `At most ${max} characters.`;
      return undefined;
    }
    case 'boolean':
      return typeof value === 'boolean' ? undefined : 'Must be on or off.';
    case 'integer':
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        return 'Must be a whole number.';
      }
      if (schema.minimum != null && value < schema.minimum) {
        return `Must be at least ${schema.minimum}.`;
      }
      if (schema.maximum != null && value > schema.maximum) {
        return `Must be at most ${schema.maximum}.`;
      }
      return undefined;
    case 'array': {
      if (!Array.isArray(value)) return 'Must be a list.';
      const allowed = schema.items?.enum;
      const bad = allowed ? value.filter((v) => !allowed.includes(v)) : [];
      return bad.length ? `Not allowed: ${bad.join(', ')}.` : undefined;
    }
    default:
      return undefined;
  }
}

/** Errors for the set values, keyed by dotted path (without the `params.` prefix). */
export function checkParams(
  actionParams: EffectorActionParams | null | undefined,
  params: Params | null | undefined,
): FieldErrors {
  const errors: FieldErrors = {};
  const schema = actionParams?.schema;
  for (const { path, value } of paramLeaves(params)) {
    if (!schema) {
      errors[path] = 'This action takes no parameters.';
      continue;
    }
    if (isLocked(actionParams?.locked, path)) {
      errors[path] = 'Locked by the operator.';
      continue;
    }
    const field = schemaAt(schema, path);
    if (!field) {
      errors[path] = 'Unknown parameter.';
      continue;
    }
    const msg = checkParamValue(field, value);
    if (msg) errors[path] = msg;
  }
  return errors;
}

/** The values another action can take: unknown and locked fields dropped. */
export function pruneParams(
  actionParams: EffectorActionParams | null | undefined,
  params: Params | null | undefined,
): Params {
  let out: Params = { ...(params ?? {}) };
  const errors = checkParams(actionParams, params);
  for (const [path, msg] of Object.entries(errors)) {
    // Keep values the user can still fix in the form; drop what the action can't take.
    if (
      msg === 'Unknown parameter.' ||
      msg === 'Locked by the operator.' ||
      msg === 'This action takes no parameters.'
    ) {
      out = unsetPath(out, path);
    }
  }
  return out;
}
