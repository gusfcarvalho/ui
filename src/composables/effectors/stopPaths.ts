// Response paths (original kebab-case keys, envelope included; array items are transparent)
// whose children must keep their keys: subject documents, plugin refs and link maps are
// user- or plugin-defined, so `team_owner` or `review_deadline` must not become camelCase.

const EFFECT_DOCUMENT = [
  'trigger.subjects.document',
  'trigger.event.document',
  'applied.refs',
  'links',
];

/** POST /api/rules/preview. */
export const PREVIEW_STOP_PATHS: readonly string[] = [
  'data.subjects.document',
  ...EFFECT_DOCUMENT.map((p) => `data.actions.targets.effect.${p}`),
];

/** GET /api/effects/{id}. */
export const EFFECT_STOP_PATHS: readonly string[] = [
  'data.applied.refs',
  ...EFFECT_DOCUMENT.map((p) => `data.document.effect.${p}`),
];

/** GET /api/rules/{id}/effects. */
export const EFFECT_LIST_STOP_PATHS: readonly string[] = ['data.applied.refs'];
