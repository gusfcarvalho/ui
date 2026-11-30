import { describe, expect, it } from 'vitest';
import {
  actionInputFrom,
  checkIdentity,
  draftFromAction,
  emptyRuleForm,
  isDuration,
  ruleInputFrom,
} from '../drafts';
import { validateActionDraft } from '../validate';
import { slackAction } from './fixtures';
import type { RuleAction } from '@/types/effectors';

describe('drafts', () => {
  it('accepts Go durations and days', () => {
    for (const ok of ['', '15m', '24h', '168h', '7d', '1d12h', '1.5h']) {
      expect(isDuration(ok)).toBe(true);
    }
    for (const bad of ['7', 'd', '1w', '-5m', 'h1']) {
      expect(isDuration(bad)).toBe(false);
    }
  });

  it('checks identities against the scheme and its value-pattern', () => {
    expect(checkIdentity('', slackAction)).toMatch(/Enter/);
    expect(checkIdentity('platform', slackAction)).toMatch(/scheme:value/);
    expect(checkIdentity('Bad:x', slackAction)).toMatch(/not a valid scheme/);
    expect(checkIdentity('github-repo:x', slackAction)).toMatch(
      /doesn't accept the github-repo scheme \(accepts slack-channel\)/,
    );
    expect(checkIdentity('slack-channel:platform', slackAction)).toMatch(
      /must match/,
    );
    expect(
      checkIdentity('slack-channel:#platform', slackAction),
    ).toBeUndefined();
    // Without an action, only the syntax is checked.
    expect(checkIdentity('anything:goes')).toBeUndefined();
  });

  it('round-trips an action and builds the rule input', () => {
    const action: RuleAction = {
      id: 'a1',
      effector: { agent: 'ag', agentName: 'notify', action: 'notify' },
      target: { expr: '"slack-user:" + subject.id' },
      repeat: '24h',
      maxRepeats: 3,
      status: 'ok',
      createdAt: '',
      updatedAt: '',
    };
    const draft = draftFromAction(action);
    expect(draft.targetMode).toBe('expr');
    expect(actionInputFrom(draft)).toEqual({
      effector: { agent: 'ag', action: 'notify' },
      target: { expr: '"slack-user:" + subject.id' },
      delay: '',
      repeat: '24h',
      maxRepeats: 3,
    });
    const form = { ...emptyRuleForm(), name: ' R ', when: 'true', for: '7d' };
    expect(ruleInputFrom(form, [draft])).toMatchObject({
      name: 'R',
      trigger: { source: 'evidence', when: 'true', for: '7d' },
      actions: [{ effector: { agent: 'ag' } }],
    });
  });

  it('validates timing fields', () => {
    const errors = validateActionDraft(
      {
        ...draftFromAction({
          id: 'a',
          effector: { agent: 'ag', action: 'notify' },
          target: { identity: 'slack-channel:#a' },
          status: 'ok',
          createdAt: '',
          updatedAt: '',
        }),
        delay: '1w',
        maxRepeats: 2,
      },
      slackAction,
    );
    expect(Object.keys(errors).sort()).toEqual(['delay', 'max-repeats']);
  });
});
