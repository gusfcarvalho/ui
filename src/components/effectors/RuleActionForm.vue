<template>
  <div class="space-y-4" data-test="rule-action-form">
    <div>
      <label
        :for="`${uid}-action`"
        class="inline-block pb-1 dark:text-slate-300"
      >
        Effector action <span class="text-red-500">*</span>
      </label>
      <select
        :id="`${uid}-action`"
        :value="selectedKey"
        class="w-full px-4 py-2 rounded-md border border-ccf-300 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-300"
        :disabled="disabled"
        data-test="action-picker"
        @change="pick(($event.target as HTMLSelectElement).value)"
      >
        <option value="" disabled>Pick an agent's effector action</option>
        <option v-if="unlisted" :value="selectedKey">
          {{ model.agentName || model.agent }} / {{ model.action }} (not
          registered)
        </option>
        <optgroup
          v-for="group in groups"
          :key="group.agent"
          :label="group.agentName"
        >
          <option
            v-for="a in group.actions"
            :key="a.name"
            :value="keyOf(a.agent, a.name)"
          >
            {{ a.name }} — {{ a.effect }} ({{ a.ruleKinds.join(', ') }}){{
              a.fresh ? '' : ' · offline'
            }}
          </option>
        </optgroup>
      </select>
      <p v-if="pickerError" class="text-sm text-red-500 mt-1">
        {{ pickerError }}
      </p>
      <p
        v-else-if="!effectorActions.length"
        class="text-xs text-gray-500 dark:text-slate-400 mt-1"
      >
        No agent has registered effector actions. They come from an agent's
        configuration.
      </p>
      <div
        v-if="selected"
        class="mt-2 rounded-md border border-ccf-300 dark:border-slate-700 p-3 text-xs text-gray-600 dark:text-slate-400 space-y-1"
        data-test="action-details"
      >
        <p v-if="selected.description">{{ selected.description }}</p>
        <p>
          Plugin <code>{{ selected.plugin }}</code> · effect
          <code>{{ selected.effect }}</code> · rule kinds
          {{ selected.ruleKinds.join(', ') }}
          <StatusTag
            :status="selected.fresh ? 'ok' : 'degraded'"
            :label="selected.fresh ? 'online' : 'offline'"
            class="ml-1"
          />
        </p>
        <p v-if="selected.targets.include.length">
          Targets: <code>{{ selected.targets.include.join(', ') }}</code>
          <span v-if="selected.targets.exclude.length">
            except <code>{{ selected.targets.exclude.join(', ') }}</code>
          </span>
        </p>
      </div>
    </div>

    <fieldset>
      <legend class="pb-1 dark:text-slate-300">
        Target <span class="text-red-500">*</span>
      </legend>
      <div class="flex gap-4 mb-2 text-sm dark:text-slate-300">
        <label class="inline-flex items-center gap-1">
          <input
            v-model="fields.targetMode.value"
            type="radio"
            value="identity"
            :disabled="disabled"
            data-test="target-mode-identity"
          />
          Fixed identity
        </label>
        <label class="inline-flex items-center gap-1">
          <input
            v-model="fields.targetMode.value"
            type="radio"
            value="expr"
            :disabled="disabled"
            data-test="target-mode-expr"
          />
          Expression
        </label>
      </div>
      <template v-if="model.targetMode === 'identity'">
        <FormInput
          v-model="fields.identity.value"
          :disabled="disabled"
          :placeholder="identityPlaceholder"
          aria-label="Target identity"
          data-test="target-identity"
        />
        <p
          v-if="shownErrors['target.identity'] && identityTouched"
          class="text-sm text-red-500 mt-1"
          data-test="target-identity-error"
        >
          {{ shownErrors['target.identity'] }}
        </p>
        <ul
          v-if="selected?.targetSchemes.length"
          class="text-xs text-gray-500 dark:text-slate-400 mt-1 space-y-0.5"
          data-test="scheme-hints"
        >
          <li v-for="s in selected.targetSchemes" :key="s.name">
            <code>{{ s.name }}:</code>
            {{ s.description || 'value' }}
            <span v-if="s.example"
              >— e.g. <code>{{ s.example }}</code></span
            >
          </li>
        </ul>
      </template>
      <CelEditor
        v-else
        v-model="fields.expr.value"
        label="Target expression (CEL returning string or list(string))"
        :source="source"
        :error="shownErrors['target.expr']"
        :readonly="disabled"
        hint='CEL returning a scheme:value string or a list of them, e.g. "slack-channel:#" + subject.labels["team"].'
      />
    </fieldset>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div>
        <label
          :for="`${uid}-delay`"
          class="inline-block pb-1 dark:text-slate-300"
          >Delay</label
        >
        <FormInput
          :id="`${uid}-delay`"
          v-model="fields.delay.value"
          :disabled="disabled"
          placeholder="7d"
          data-test="action-delay"
        />
        <p v-if="shownErrors.delay" class="text-sm text-red-500 mt-1">
          {{ shownErrors.delay }}
        </p>
        <p v-else class="text-xs text-gray-500 dark:text-slate-400 mt-1">
          Wait this long after the rule matches.
        </p>
      </div>
      <div>
        <label
          :for="`${uid}-repeat`"
          class="inline-block pb-1 dark:text-slate-300"
          >Repeat</label
        >
        <FormInput
          :id="`${uid}-repeat`"
          v-model="fields.repeat.value"
          :disabled="disabled"
          placeholder="24h"
          data-test="action-repeat"
        />
        <p v-if="shownErrors.repeat" class="text-sm text-red-500 mt-1">
          {{ shownErrors.repeat }}
        </p>
        <p v-else class="text-xs text-gray-500 dark:text-slate-400 mt-1">
          Deliver again at this interval while active.
        </p>
      </div>
      <div>
        <label :for="`${uid}-max`" class="inline-block pb-1 dark:text-slate-300"
          >Max repeats</label
        >
        <FormInput
          :id="`${uid}-max`"
          :model-value="model.maxRepeats ?? ''"
          type="number"
          min="0"
          :disabled="disabled"
          data-test="action-max-repeats"
          @update:model-value="setMaxRepeats"
        />
        <p v-if="shownErrors['max-repeats']" class="text-sm text-red-500 mt-1">
          {{ shownErrors['max-repeats'] }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// One rule action: the agent and its effector action (registered by the agent, read-only
// here), the target (a fixed identity checked against the scheme's value-pattern, or a CEL
// expression), and the timing. Server errors are this action's 422 field errors, unprefixed.
import { computed, ref, useId, watch } from 'vue';
import FormInput from '@/components/forms/FormInput.vue';
import CelEditor from './CelEditor.vue';
import StatusTag from './StatusTag.vue';
import { groupByAgent, type FieldErrors } from '@/composables/effectors';
import type { RuleActionDraft } from './drafts';
import { validateActionDraft } from './validate';
import type { EffectorAction, RuleSource } from '@/types/effectors';

const model = defineModel<RuleActionDraft>({ required: true });

const props = withDefaults(
  defineProps<{
    effectorActions: EffectorAction[];
    source?: RuleSource;
    errors?: FieldErrors;
    disabled?: boolean;
  }>(),
  { source: undefined, errors: () => ({}), disabled: false },
);

const uid = `rule-action-${useId()}`;

// Each field writes a new draft (never mutates the parent's object).
function field<K extends keyof RuleActionDraft>(key: K) {
  return computed({
    get: () => model.value[key],
    set: (v: RuleActionDraft[K]) => {
      model.value = { ...model.value, [key]: v };
    },
  });
}
const fields = {
  targetMode: field('targetMode'),
  identity: field('identity'),
  expr: field('expr'),
  delay: field('delay'),
  repeat: field('repeat'),
};
const SEP = '::';
const keyOf = (agent: string, action: string) =>
  agent || action ? `${agent}${SEP}${action}` : '';

const groups = computed(() => groupByAgent(props.effectorActions));

const selectedKey = computed(() =>
  keyOf(model.value.agent, model.value.action),
);

const selected = computed(() =>
  props.effectorActions.find(
    (a) => a.agent === model.value.agent && a.name === model.value.action,
  ),
);

const unlisted = computed(() => !!selectedKey.value && !selected.value);

const clientErrors = computed(() =>
  validateActionDraft(model.value, selected.value),
);

/** Server errors win; client errors fill in. */
const shownErrors = computed<FieldErrors>(() => ({
  ...clientErrors.value,
  ...props.errors,
}));

const pickerError = computed(
  () =>
    props.errors['effector.agent'] ??
    props.errors['effector.action'] ??
    props.errors.effector,
);

const identityPlaceholder = computed(
  () => selected.value?.targetSchemes[0]?.example ?? 'slack-channel:#platform',
);

// Don't flag an empty identity before the user has typed one.
const identityTouched = ref(
  !!model.value.identity || !!props.errors['target.identity'],
);
watch(
  () => model.value.identity,
  (v) => {
    if (v) identityTouched.value = true;
  },
);
watch(
  () => props.errors,
  (e) => {
    if (e['target.identity']) identityTouched.value = true;
  },
);

function pick(key: string) {
  const [agent, action] = key.split(SEP);
  const a = props.effectorActions.find(
    (x) => x.agent === agent && x.name === action,
  );
  model.value = {
    ...model.value,
    agent,
    action,
    agentName: a?.agentName ?? model.value.agentName,
  };
}

function setMaxRepeats(value: unknown) {
  const n = value === '' || value == null ? null : Number(value);
  model.value = {
    ...model.value,
    maxRepeats: n == null || Number.isNaN(n) ? null : n,
  };
}

defineExpose({ clientErrors });
</script>
