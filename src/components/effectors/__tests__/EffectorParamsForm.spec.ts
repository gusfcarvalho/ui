import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import EffectorParamsForm from '../EffectorParamsForm.vue';
import type { Params } from '../params';
import type { EffectorActionParams } from '@/types/effectors';
import { notifyChannel, notifyOwner } from './fixtures';

function mountForm(
  params: EffectorActionParams,
  value: Params = {},
  extra: Record<string, unknown> = {},
) {
  const wrapper = mount(EffectorParamsForm, {
    props: {
      modelValue: value,
      'onUpdate:modelValue': (v: Params) => wrapper.setProps({ modelValue: v }),
      params,
      ...extra,
    },
  });
  return wrapper;
}

const current = (w: ReturnType<typeof mountForm>) =>
  w.props('modelValue') as Params;

const field = (w: ReturnType<typeof mountForm>, path: string) =>
  w.find(`[data-param-path="${path}"]`);

async function open(w: ReturnType<typeof mountForm>) {
  await w.find('[data-test="params-toggle"]').trigger('click');
}

describe('EffectorParamsForm', () => {
  it('is collapsed by default and counts the set values', async () => {
    const w = mountForm(notifyOwner.params!, {
      style: 'bad',
      on: { repeated: { text: 'x' } },
    });
    expect(w.find('[data-test="params-toggle"]').text()).toContain(
      'Customise (2 set)',
    );
    expect(w.find('[data-test="params-body"]').exists()).toBe(false);
    await open(w);
    expect(w.find('[data-test="params-body"]').exists()).toBe(true);
  });

  it('renders each schema type with its default', async () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });

    // enum → a dropdown with a "Default (…)" choice.
    const style = field(w, 'style').find('select');
    expect(style.findAll('option').map((o) => o.text())).toEqual([
      'Default (neutral)',
      'neutral',
      'good',
      'bad',
      'warning',
    ]);
    expect(field(w, 'layout').find('select').exists()).toBe(true);

    // boolean → a switch showing the default state.
    const labels = field(w, 'show_labels').find('input[type="checkbox"]');
    expect(labels.attributes('role')).toBe('switch');
    expect((labels.element as HTMLInputElement).checked).toBe(true);
    expect(field(w, 'show_labels').text()).toContain('(default)');
    expect(field(w, 'show_labels').text()).toContain(
      "List the subject's labels",
    );

    // integer → a number field with bounds; the default is the placeholder.
    const lines = field(w, 'max_lines').find('input[type="number"]');
    expect(lines.attributes()).toMatchObject({
      min: '1',
      max: '20',
      placeholder: '5',
    });

    // array of enum → a multi-select (one checkbox per option).
    expect(
      field(w, 'mentions')
        .findAll('input[type="checkbox"]')
        .map((i) => (i.element as HTMLInputElement).checked),
    ).toEqual([false, false, true]);

    // template → a text area with the variables listed.
    const title = field(w, 'title');
    expect(title.find('textarea').attributes('placeholder')).toBe('{{.Rule}}');
    expect(title.find('[data-test="param-variables"]').text()).toContain(
      '{{.Subject.Title}}',
    );

    // plain string → a text field with maxLength.
    expect(
      field(w, 'footer').find('input[type="text"]').attributes(),
    ).toMatchObject({ maxlength: '10' });
  });

  it('shows one section per transition, in lifecycle order, with labels', () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });
    const titles = w
      .findAll('[data-test="params-section-title"]')
      .map((t) => t.text());
    expect(titles).toEqual([
      'Per transition',
      'When it activates activated',
      'On each repeat repeated',
      'When it clears cleared',
    ]);
    expect(field(w, 'on.repeated.text').exists()).toBe(true);
    expect(field(w, 'on.cleared.resolve').exists()).toBe(true);
  });

  it("shows locked fields read-only with the operator's value", () => {
    const w = mountForm(notifyChannel.params!, {}, { expanded: true });
    const layout = field(w, 'layout');
    expect(layout.find('select').exists()).toBe(false);
    expect(layout.find('[data-test="param-locked"]').text()).toContain('short');
    expect(layout.text()).toContain('Locked by the operator');
    // Not locked on the other action.
    const owner = mountForm(notifyOwner.params!, {}, { expanded: true });
    expect(field(owner, 'layout').find('select').exists()).toBe(true);
  });

  it('locks every field with "*"', () => {
    const w = mountForm(
      { ...notifyOwner.params!, locked: ['*'] },
      {},
      { expanded: true },
    );
    expect(w.findAll('[data-test="param-input"]')).toHaveLength(0);
    expect(w.find('[data-test="params-toggle"]').text()).toContain(
      'locked by the operator',
    );
  });

  it('emits only the changed keys, nested as the schema declares them', async () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });
    await field(w, 'style').find('select').setValue('bad');
    expect(current(w)).toEqual({ style: 'bad' });

    await field(w, 'on.repeated.text')
      .find('textarea')
      .setValue('Still {{.Rule}}');
    await field(w, 'show_labels').find('input').setValue(false);
    await field(w, 'max_lines').find('input').setValue('7');
    await field(w, 'mentions')
      .find('[data-test="param-option-here"]')
      .setValue(true);
    expect(current(w)).toEqual({
      style: 'bad',
      show_labels: false,
      max_lines: 7,
      mentions: ['here', 'owner'],
      on: { repeated: { text: 'Still {{.Rule}}' } },
    });
    expect(w.find('[data-test="params-toggle"]').text()).toContain('(5 set)');
  });

  it('resets a field to its default by removing the key', async () => {
    const w = mountForm(
      notifyOwner.params!,
      { style: 'bad', on: { repeated: { text: 'x' } } },
      { expanded: true },
    );
    await w.find('[data-test="param-reset-style"]').trigger('click');
    expect(current(w)).toEqual({ on: { repeated: { text: 'x' } } });
    // Removing the last value under `on` drops the empty parents too.
    await w.find('[data-test="param-reset-on.repeated.text"]').trigger('click');
    expect(current(w)).toEqual({});
    // Emptying a text field or picking "Default" also resets.
    await field(w, 'title').find('textarea').setValue('T');
    expect(current(w)).toEqual({ title: 'T' });
    await field(w, 'title').find('textarea').setValue('');
    expect(current(w)).toEqual({});
    await field(w, 'style').find('select').setValue('good');
    await field(w, 'style').find('select').setValue('');
    expect(current(w)).toEqual({});
  });

  it('inserts a template variable', async () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });
    const btn = field(w, 'title')
      .findAll('[data-test="param-variables"] button')
      .find((b) => b.text() === '{{.Subject.Title}}');
    await btn!.trigger('click');
    expect(current(w)).toEqual({ title: '{{.Subject.Title}}' });
  });

  it('flags out-of-range values and shows server errors, opening itself', async () => {
    const w = mountForm(
      notifyOwner.params!,
      { max_lines: 50 },
      { expanded: true },
    );
    expect(w.find('[data-test="param-error-max_lines"]').text()).toBe(
      'Must be at most 20.',
    );
    const closed = mountForm(
      notifyOwner.params!,
      {},
      {
        errors: {
          style: '"purple" is not one of neutral, good, bad, warning',
          bogus: 'unknown parameter',
        },
      },
    );
    expect(closed.find('[data-test="params-body"]').exists()).toBe(true);
    expect(closed.find('[data-test="param-error-style"]').text()).toContain(
      'not one of',
    );
    expect(closed.find('[data-test="params-orphan-error"]').text()).toBe(
      'bogus: unknown parameter',
    );
  });

  it('renders nothing for an action without parameters', () => {
    const w = mountForm({ schema: null });
    expect(w.find('[data-test="params-form"]').exists()).toBe(false);
  });

  // A saved rule action whose params stopped matching (the operator locked a field, the
  // plugin dropped one) is degraded until they're fixed: the form must let the user remove
  // them, or the action can never be saved again.
  it('removes a value the operator has since locked', async () => {
    const w = mountForm(
      notifyChannel.params!,
      { layout: 'detailed', style: 'bad' },
      { expanded: true },
    );
    const layout = field(w, 'layout');
    expect(layout.find('[data-test="param-locked"]').exists()).toBe(true);
    expect(layout.find('[data-test="param-error-layout"]').text()).toContain(
      'Locked by the operator',
    );
    await w.find('[data-test="param-reset-layout"]').trigger('click');
    expect(current(w)).toEqual({ style: 'bad' });
  });

  it('removes values the schema no longer declares', async () => {
    const w = mountForm(
      notifyOwner.params!,
      { bogus: 1, on: { gone: { text: 'x' } }, style: 'bad' },
      { expanded: true },
    );
    await w.find('[data-test="params-orphan-remove-bogus"]').trigger('click');
    await w
      .find('[data-test="params-orphan-remove-on.gone.text"]')
      .trigger('click');
    expect(current(w)).toEqual({ style: 'bad' });
  });

  it('shows values set on an action that takes no parameters, to remove them', async () => {
    const w = mountForm({ schema: null }, { layout: 'short' });
    expect(w.find('[data-test="params-form"]').exists()).toBe(true);
    await open(w);
    expect(w.find('[data-test="params-orphan-error"]').text()).toContain(
      'takes no parameters',
    );
    await w.find('[data-test="params-orphan-remove-layout"]').trigger('click');
    expect(current(w)).toEqual({});
  });
});
