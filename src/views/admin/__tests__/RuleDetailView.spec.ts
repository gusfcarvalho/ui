import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RuleDetailView from '../RuleDetailView.vue';
import EffectDetailView from '../EffectDetailView.vue';
import type { Rule } from '@/types/effectors';

const state = vi.hoisted(() => ({
  params: { id: 'r1', effectId: 'e1' } as Record<string, string>,
  getRule: vi.fn(),
  listRuleEffects: vi.fn(),
  getEffect: vi.fn(),
  getEffectHistory: vi.fn(),
  getEffectDeliveries: vi.fn(),
  redeliverEffect: vi.fn(),
  toastAdd: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: state.params }),
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
}));
vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: state.toastAdd }),
}));
vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ can: () => true }),
}));
vi.mock('@/composables/effectors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/composables/effectors')>()),
  useRules: () => ({ getRule: state.getRule }),
  useEffects: () => ({
    listRuleEffects: state.listRuleEffects,
    getEffect: state.getEffect,
    getEffectHistory: state.getEffectHistory,
    getEffectDeliveries: state.getEffectDeliveries,
    redeliverEffect: state.redeliverEffect,
  }),
}));

const stubs = {
  RouterLinkButton: { props: ['to'], template: '<a><slot /></a>' },
};

const rule = {
  id: 'r1',
  name: 'Payments alerts',
  description: '',
  enabled: false,
  trigger: { source: 'evidence', when: 'subject.status == "x"', for: '15m' },
  actions: [],
  errors: [
    {
      subjectId: 's1',
      expression: 'x',
      error: 'boom',
      count: 1,
      firstSeen: '',
      lastSeen: '',
    },
  ],
  createdAt: '',
  updatedAt: '',
} as Rule;

beforeEach(() => {
  vi.clearAllMocks();
  state.getRule.mockResolvedValue(rule);
  state.listRuleEffects.mockResolvedValue([]);
});

describe('RuleDetailView', () => {
  it('shows the trigger, errors and effects, and filters effects by state', async () => {
    const wrapper = mount(RuleDetailView, { global: { stubs } });
    await flushPromises();
    expect(wrapper.find('[data-test="rule-when"]').text()).toBe(
      'subject.status == "x"',
    );
    expect(wrapper.find('[data-test="rule-enabled-status"]').text()).toBe(
      'disabled',
    );
    expect(wrapper.findAll('[data-test="rule-error-row"]')).toHaveLength(1);
    expect(state.listRuleEffects).toHaveBeenCalledWith('r1', undefined);
    await wrapper.find('[data-test="effect-state-filter"]').setValue('active');
    await flushPromises();
    expect(state.listRuleEffects).toHaveBeenLastCalledWith('r1', 'active');
  });
});

describe('EffectDetailView', () => {
  it('loads the effect, history and deliveries and redelivers', async () => {
    state.getEffect.mockResolvedValue({
      id: 'e1',
      ruleId: 'r1',
      target: 'slack-channel:#a',
      effectorAction: 'notify',
      state: 'active',
      generation: 2,
      repeatCount: 0,
      held: true,
      subjects: [],
    });
    state.getEffectHistory.mockResolvedValue([]);
    state.getEffectDeliveries.mockRejectedValue(new Error('x'));
    state.redeliverEffect.mockResolvedValue({});
    const wrapper = mount(EffectDetailView, { global: { stubs } });
    await flushPromises();
    expect(wrapper.find('[data-test="effect-detail"]').exists()).toBe(true);
    await wrapper.find('[data-test="effect-redeliver"]').trigger('click');
    await flushPromises();
    expect(state.redeliverEffect).toHaveBeenCalledWith('e1');
    expect(state.getEffect).toHaveBeenCalledTimes(2);
  });
});
