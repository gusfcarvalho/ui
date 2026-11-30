import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import RuleActionForm from '../RuleActionForm.vue';
import { emptyActionDraft, type RuleActionDraft } from '../drafts';
import { evidenceSource, githubAction, slackAction } from './fixtures';

vi.mock('@/components/code-editor', async () => {
  const stub = await import('./codeEditorStub');
  const real =
    await import('@/components/code-editor/languages/cel-completion');
  return { CodeEditor: stub.CodeEditor, parseCelIssues: real.parseCelIssues };
});

function mountForm(draft: RuleActionDraft = emptyActionDraft(), errors = {}) {
  const wrapper = mount(RuleActionForm, {
    props: {
      modelValue: draft,
      'onUpdate:modelValue': (v: RuleActionDraft) =>
        wrapper.setProps({ modelValue: v }),
      effectorActions: [slackAction, githubAction],
      source: evidenceSource,
      errors,
    },
  });
  return wrapper;
}

const current = (w: ReturnType<typeof mountForm>) =>
  w.props('modelValue') as RuleActionDraft;

describe('RuleActionForm', () => {
  it('groups effector actions by agent and picks one', async () => {
    const wrapper = mountForm();
    const groups = wrapper.findAll('optgroup');
    expect(groups.map((g) => g.attributes('label'))).toEqual([
      'platform-github',
      'platform-notify',
    ]);
    expect(groups[0].text()).toContain(
      'apply-branch-baseline — remediate-apply (state) · offline',
    );
    await wrapper
      .find('[data-test="action-picker"]')
      .setValue('agent-notify::notify-platform');
    expect(current(wrapper)).toMatchObject({
      agent: 'agent-notify',
      action: 'notify-platform',
      agentName: 'platform-notify',
    });
    expect(wrapper.find('[data-test="action-details"]').text()).toContain(
      'slack-channel:#platform-*',
    );
    expect(wrapper.find('[data-test="scheme-hints"]').text()).toContain(
      'channel name with # — e.g. slack-channel:#platform',
    );
  });

  it('validates a fixed identity against the value-pattern', async () => {
    const wrapper = mountForm({
      ...emptyActionDraft(),
      agent: 'agent-notify',
      action: 'notify-platform',
    });
    const input = wrapper.find('[data-test="target-identity"]');
    expect(wrapper.find('[data-test="target-identity-error"]').exists()).toBe(
      false,
    );
    await input.setValue('slack-channel:platform');
    expect(
      wrapper.find('[data-test="target-identity-error"]').text(),
    ).toContain('must match #[a-z0-9_-]+ (channel name with #)');
    await input.setValue('slack-channel:#platform');
    expect(wrapper.find('[data-test="target-identity-error"]').exists()).toBe(
      false,
    );
  });

  it('switches between a fixed identity and an expression', async () => {
    const wrapper = mountForm({
      ...emptyActionDraft(),
      agent: 'agent-notify',
      action: 'notify-platform',
    });
    await wrapper.find('[data-test="target-mode-expr"]').setValue(true);
    expect(current(wrapper).targetMode).toBe('expr');
    expect(wrapper.find('[data-test="target-identity"]').exists()).toBe(false);
    const editor = wrapper.find('[data-test="cel-editor"] textarea');
    expect(editor.exists()).toBe(true);
    await editor.setValue('"slack-channel:#" + subject.labels["team"]');
    expect(current(wrapper).expr).toContain('subject.labels');
    await wrapper.find('[data-test="target-mode-identity"]').setValue(true);
    expect(current(wrapper).targetMode).toBe('identity');
  });

  it('shows server errors and keeps an unregistered action selectable', async () => {
    const wrapper = mountForm(
      {
        ...emptyActionDraft(),
        agent: 'gone',
        agentName: 'old-agent',
        action: 'notify',
        identity: 'slack-channel:#a',
      },
      { 'effector.action': 'old-agent has no effector action "notify"' },
    );
    await nextTick();
    expect(wrapper.text()).toContain('old-agent / notify (not registered)');
    expect(wrapper.text()).toContain('has no effector action');
  });
});
