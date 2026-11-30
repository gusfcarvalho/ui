// Form models for the rule editor and the pure conversions to and from the API shapes.
import type {
  EffectorAction,
  EffectorTargetScheme,
  Rule,
  RuleAction,
  RuleActionInput,
  RuleActionStatus,
  RuleInput,
} from '@/types/effectors';

export interface RuleFormModel {
  name: string;
  description: string;
  enabled: boolean;
  source: string;
  when: string;
  for: string;
}

export type TargetMode = 'identity' | 'expr';

/** A rule action being written; `id` is set once the API has it. */
export interface RuleActionDraft {
  id?: string;
  agent: string;
  agentName?: string;
  action: string;
  targetMode: TargetMode;
  identity: string;
  expr: string;
  delay: string;
  repeat: string;
  maxRepeats: number | null;
  status?: RuleActionStatus;
}

export function emptyRuleForm(source = 'evidence'): RuleFormModel {
  return {
    name: '',
    description: '',
    enabled: true,
    source,
    when: '',
    for: '',
  };
}

export function ruleFormFrom(rule: Rule): RuleFormModel {
  return {
    name: rule.name,
    description: rule.description ?? '',
    enabled: rule.enabled,
    source: rule.trigger.source,
    when: rule.trigger.when ?? '',
    for: rule.trigger.for ?? '',
  };
}

export function emptyActionDraft(): RuleActionDraft {
  return {
    agent: '',
    action: '',
    targetMode: 'identity',
    identity: '',
    expr: '',
    delay: '',
    repeat: '',
    maxRepeats: null,
  };
}

export function draftFromAction(action: RuleAction): RuleActionDraft {
  const expr = action.target.expr ?? '';
  return {
    id: action.id,
    agent: action.effector.agent,
    agentName: action.effector.agentName,
    action: action.effector.action,
    targetMode: expr ? 'expr' : 'identity',
    identity: action.target.identity ?? '',
    expr,
    delay: action.delay ?? '',
    repeat: action.repeat ?? '',
    maxRepeats: action.maxRepeats ?? null,
    status: action.status,
  };
}

export function actionInputFrom(draft: RuleActionDraft): RuleActionInput {
  return {
    effector: { agent: draft.agent, action: draft.action },
    target:
      draft.targetMode === 'expr'
        ? { expr: draft.expr }
        : { identity: draft.identity },
    delay: draft.delay,
    repeat: draft.repeat,
    maxRepeats: draft.maxRepeats ?? undefined,
  };
}

export function ruleInputFrom(
  form: RuleFormModel,
  actions: RuleActionDraft[] = [],
): RuleInput {
  return {
    name: form.name.trim(),
    description: form.description,
    enabled: form.enabled,
    trigger: {
      source: form.source,
      when: form.when,
      ...(form.for.trim() ? { for: form.for.trim() } : {}),
    },
    actions: actions.map(actionInputFrom),
  };
}

const DURATION = /^(?:\d+d)?(?:\d+(?:\.\d+)?(?:ns|us|µs|ms|s|m|h))*$/;

/** Go-style durations plus days (`15m`, `24h`, `7d`, `1d12h`); empty is allowed. */
export function isDuration(value: string): boolean {
  const v = value.trim();
  return v === '' || (DURATION.test(v) && /\d/.test(v));
}

const SCHEME = /^[a-z][a-z0-9-]*$/;

/** The target scheme an identity names, if the action declares it. */
export function schemeOf(
  identity: string,
  action?: EffectorAction,
): EffectorTargetScheme | undefined {
  const scheme = identity.split(':', 1)[0];
  return action?.targetSchemes.find((s) => s.name === scheme);
}

/**
 * Client-side check of a fixed identity: `scheme:value` syntax, a scheme the action
 * declares, and the scheme's `value-pattern` (RE2, anchored; JS RegExp covers the common
 * subset, and the API checks again). Returns an error message, or undefined when it passes.
 */
export function checkIdentity(
  identity: string,
  action?: EffectorAction,
): string | undefined {
  const value = identity.trim();
  if (!value) return 'Enter a target identity.';
  const idx = value.indexOf(':');
  if (idx <= 0) return 'Use scheme:value, for example slack-channel:#platform.';
  const scheme = value.slice(0, idx);
  const rest = value.slice(idx + 1);
  if (!SCHEME.test(scheme)) return `"${scheme}" is not a valid scheme name.`;
  if (!rest) return 'The value after the scheme is empty.';
  if (!action) return undefined;
  const declared = schemeOf(value, action);
  if (!declared) {
    const names = action.targetSchemes.map((s) => s.name).join(', ');
    return `${action.name} doesn't accept the ${scheme} scheme${names ? ` (accepts ${names})` : ''}.`;
  }
  if (declared.valuePattern) {
    let re: RegExp | undefined;
    try {
      re = new RegExp(`^(?:${declared.valuePattern})$`);
    } catch {
      re = undefined; // Not expressible in JS: leave it to the API.
    }
    if (re && !re.test(rest)) {
      return `The value must match ${declared.valuePattern}${declared.description ? ` (${declared.description})` : ''}.`;
    }
  }
  return undefined;
}

/** A short description of an action's target: the identity or the expression. */
export function targetSummary(draft: {
  targetMode: TargetMode;
  identity: string;
  expr: string;
}): string {
  return draft.targetMode === 'expr' ? draft.expr : draft.identity;
}
