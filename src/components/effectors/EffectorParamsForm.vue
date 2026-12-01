<template>
  <section
    v-if="sections.length || setCount"
    class="rounded-md border border-ccf-300 dark:border-slate-700"
    data-test="params-form"
  >
    <button
      type="button"
      class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium text-gray-900 dark:text-slate-200"
      :aria-expanded="open"
      data-test="params-toggle"
      @click="open = !open"
    >
      <span>
        <i
          :class="open ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"
          class="mr-1 text-xs"
          aria-hidden="true"
        ></i>
        Customise ({{ setCount }} set)
        <span
          v-if="lockedAll"
          class="ml-1 text-xs font-normal text-amber-700 dark:text-amber-300"
          >· locked by the operator</span
        >
      </span>
      <span
        v-if="errorCount"
        class="text-xs font-normal text-red-500"
        data-test="params-error-count"
        >{{ errorCount }} error{{ errorCount === 1 ? '' : 's' }}</span
      >
    </button>

    <div
      v-if="open"
      class="space-y-4 border-t border-ccf-300 dark:border-slate-700 px-3 py-3"
      data-test="params-body"
    >
      <p class="text-xs text-gray-500 dark:text-slate-400">
        What the action does, within what its plugin declares. Fields you leave
        alone take the default shown; only the ones you change are saved with
        the rule.
      </p>
      <template v-for="section in sections" :key="section.path">
        <div
          v-if="section.path"
          :class="[
            'pt-2',
            section.depth > 1
              ? 'ml-3 border-l-2 border-ccf-200 dark:border-slate-700 pl-3'
              : '',
          ]"
          :data-test="`params-section-${section.path}`"
        >
          <h4
            class="text-sm font-semibold text-gray-900 dark:text-slate-200"
            data-test="params-section-title"
          >
            {{ section.title }}
            <code
              v-if="section.transition"
              class="ml-1 text-xs font-normal text-gray-500 dark:text-slate-400"
              >{{ section.transition }}</code
            >
          </h4>
          <p
            v-if="section.description"
            class="text-xs text-gray-500 dark:text-slate-400"
          >
            {{ section.description }}
          </p>
        </div>
        <div
          v-if="section.fields.length"
          :class="[
            'grid grid-cols-1 gap-4',
            section.depth > 1
              ? 'ml-3 border-l-2 border-ccf-200 dark:border-slate-700 pl-3'
              : section.depth === 1
                ? 'pl-0'
                : '',
          ]"
        >
          <EffectorParamField
            v-for="f in section.fields"
            :key="f.path"
            :path="f.path"
            :field-key="f.key"
            :schema="f.schema"
            :value="getPath(model, f.path)"
            :default-value="defaultFor(params, f.path)"
            :locked="isLocked(params?.locked, f.path)"
            :error="shownErrors[f.path]"
            :disabled="disabled"
            @set="(v) => set(f.path, v)"
            @reset="reset(f.path)"
          />
        </div>
      </template>
      <p
        v-for="(msg, path) in orphanErrors"
        :key="path"
        class="text-sm text-red-500"
        data-test="params-orphan-error"
      >
        {{ path }}: {{ msg }}
        <!-- A value the form has no field for can't be edited, only removed. -->
        <button
          v-if="!disabled && getPath(model, String(path)) !== undefined"
          type="button"
          class="ml-1 text-xs text-blue-600 hover:underline dark:text-blue-400"
          :data-test="`params-orphan-remove-${path}`"
          @click="reset(String(path))"
        >
          Remove
        </button>
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
// A form built from an effector action's parameter schema (action-parameters.md). It edits
// the rule action's `params`: only the values the user changes are kept, nested as the
// schema declares them; "Reset to default" removes a key. Locked fields show the operator's
// value read-only. Collapsed by default, it opens on its own when a field has an error.
import { computed, ref, watch } from 'vue';
import type { EffectorActionParams } from '@/types/effectors';
import type { FieldErrors } from '@/composables/effectors';
import EffectorParamField from './EffectorParamField.vue';
import {
  checkParams,
  countSet,
  defaultFor,
  getPath,
  isLocked,
  paramSections,
  setPath,
  unsetPath,
  type Params,
} from './params';

const model = defineModel<Params>({ required: true });

const props = withDefaults(
  defineProps<{
    /** The effector action's parameters (schema, operator defaults, locked paths). */
    params?: EffectorActionParams | null;
    /** Server errors keyed by dotted path, without the `params.` prefix. */
    errors?: FieldErrors;
    disabled?: boolean;
    /** Start expanded. */
    expanded?: boolean;
  }>(),
  { params: undefined, errors: () => ({}), disabled: false, expanded: false },
);

const sections = computed(() => paramSections(props.params?.schema));
const setCount = computed(() => countSet(model.value));
const lockedAll = computed(() => !!props.params?.locked?.includes('*'));

/** Server errors win; client errors fill in. */
const shownErrors = computed<FieldErrors>(() => ({
  ...checkParams(props.params, model.value),
  ...props.errors,
}));
const errorCount = computed(() => Object.keys(shownErrors.value).length);

const fieldPaths = computed(
  () => new Set(sections.value.flatMap((s) => s.fields.map((f) => f.path))),
);
/** Errors for paths the form has no field for (unknown parameters). */
const orphanErrors = computed<FieldErrors>(() =>
  Object.fromEntries(
    Object.entries(shownErrors.value).filter(([p]) => !fieldPaths.value.has(p)),
  ),
);

const open = ref(props.expanded || Object.keys(props.errors).length > 0);
watch(
  () => props.errors,
  (e) => {
    if (Object.keys(e).length) open.value = true;
  },
);

function set(path: string, value: unknown) {
  model.value = setPath(model.value, path, value);
}

function reset(path: string) {
  model.value = unsetPath(model.value, path);
}
</script>
