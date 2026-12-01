import type {
  Effect,
  EffectorAction,
  EffectorTargetScheme,
  ParamSchema,
  RuleSource,
} from '@/types/effectors';

// The evidence source as GET /api/rules/sources declares it (after camelCasing; field names
// are values and stay verbatim).
export const evidenceSource: RuleSource = {
  name: 'evidence',
  description: 'Evidence streams.',
  kinds: ['state'],
  authzResource: 'evidence',
  subject: 'Subject',
  variables: [
    { name: 'subject', type: 'Subject', description: 'The subject.' },
    { name: 'now', type: 'timestamp', description: 'The evaluation time.' },
  ],
  types: [
    {
      name: 'Subject',
      description: 'An evidence stream.',
      fields: [
        { name: 'id', type: 'string', description: 'The stream UUID.' },
        { name: 'title', type: 'string', description: 'Title.' },
        { name: 'status', type: 'string', description: 'Status.' },
        { name: 'labels', type: 'map(string, string)', description: 'Labels.' },
        {
          name: 'expires',
          type: 'timestamp',
          optional: true,
          description: 'Expiry.',
        },
        {
          name: 'review_deadline',
          type: 'timestamp',
          optional: true,
          description: 'A snake_case field.',
        },
        {
          name: 'components',
          type: 'list(Component)',
          description: 'Components.',
        },
      ],
    },
    {
      name: 'Component',
      description: 'A component.',
      fields: [
        { name: 'id', type: 'string', description: 'UUID.' },
        { name: 'title', type: 'string', description: 'Title.' },
        {
          name: 'labels',
          type: 'map(string, string)',
          description: 'Identity labels.',
        },
      ],
    },
  ],
  events: [],
  functions: [],
  extensions: ['strings', 'lists', 'math'],
};

export const slackAction: EffectorAction = {
  agent: 'agent-notify',
  agentName: 'platform-notify',
  name: 'notify-platform',
  description: 'Short alert to platform channels',
  plugin: 'slack',
  effect: 'notify',
  ruleKinds: ['state', 'event'],
  targets: { include: ['slack-channel:#platform-*'], exclude: [] },
  targetSchemes: [
    {
      name: 'slack-channel',
      valuePattern: '#[a-z0-9_-]+',
      description: 'channel name with #',
      example: 'slack-channel:#platform',
    },
  ],
  publishTargets: false,
  supportsExceptions: false,
  observations: [],
  fresh: true,
  instances: 1,
};

export const githubAction: EffectorAction = {
  ...slackAction,
  agent: 'agent-github',
  agentName: 'platform-github',
  name: 'apply-branch-baseline',
  description: 'Re-apply the branch protection baseline',
  plugin: 'github-settings',
  effect: 'remediate-apply',
  ruleKinds: ['state'],
  targets: { include: ['github-repo:github.com/acme/*'], exclude: [] },
  targetSchemes: [
    {
      name: 'github-repo',
      valuePattern: 'github\\.com/[^/]+/[^/]+',
      description: 'host/owner/repo',
      example: 'github-repo:github.com/acme/repo-1',
    },
  ],
  fresh: false,
};

export const effect: Effect = {
  id: 'e1',
  ruleId: 'r1',
  ruleActionId: 'a1',
  agent: 'ag',
  effectorAction: 'notify-platform',
  target: 'slack-channel:#platform',
  state: 'active',
  generation: 4,
  transition: 'updated',
  repeatCount: 0,
  activeSince: '2026-01-01T00:00:00Z',
  applied: { generation: 3, status: 'applied', at: '2026-01-01T00:00:00Z' },
  held: true,
  subjects: [
    { id: 's1', matchedSince: '2026-01-01T00:00:00Z' },
    { id: 's2', matchedSince: '2026-01-01T00:00:00Z' },
  ],
  createdAt: '',
  updatedAt: '',
};

// ── Action parameters (as GET /api/effector-actions returns them: keys verbatim) ──────

const variables = [
  { name: '.Rule', description: "The rule's name" },
  { name: '.Subject.Title', description: "The subject's title" },
];

/** Every construct of the schema subset, shaped like the Slack plugin's schema. */
export const slackParamsSchema: ParamSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    on: {
      type: 'object',
      title: 'Per transition',
      description: 'What to do on each transition',
      properties: {
        cleared: {
          type: 'object',
          title: 'Cleared',
          description: 'Subjects leaving, and the effect clearing',
          properties: {
            resolve: { type: 'boolean', title: 'Resolve', default: true },
            text: {
              type: 'string',
              format: 'template',
              title: 'Reply text',
              default: 'No longer matching.',
              'x-ccf-variables': variables,
            },
          },
        },
        repeated: {
          type: 'object',
          title: 'Repeated',
          description: 'A repeat',
          properties: {
            reply: { type: 'boolean', title: 'Reply', default: true },
            text: {
              type: 'string',
              format: 'template',
              title: 'Reply text',
              default: 'Reminder {{.RepeatCount}}',
              'x-ccf-variables': variables,
            },
          },
        },
        activated: {
          type: 'object',
          title: 'Activated',
          properties: {
            post: { type: 'boolean', title: 'Post', default: true },
          },
        },
      },
    },
    layout: {
      type: 'string',
      enum: ['short', 'detailed'],
      title: 'Layout',
      default: 'detailed',
      description: 'One line per subject, or details',
    },
    style: {
      type: 'string',
      enum: ['neutral', 'good', 'bad', 'warning'],
      title: 'Style',
      default: 'neutral',
    },
    title: {
      type: 'string',
      format: 'template',
      title: 'Title',
      default: '{{.Rule}}',
      description: 'The message title (Go text/template)',
      'x-ccf-variables': variables,
    },
    footer: { type: 'string', title: 'Footer', maxLength: 10 },
    show_labels: {
      type: 'boolean',
      title: 'Show labels',
      default: true,
      description: "List the subject's labels",
    },
    max_lines: { type: 'integer', minimum: 1, maximum: 20, default: 5 },
    mentions: {
      type: 'array',
      title: 'Mentions',
      items: { type: 'string', enum: ['here', 'channel', 'owner'] },
      default: ['owner'],
    },
  },
};

const slackEffectiveDefaults = {
  on: {
    activated: { post: true },
    cleared: { resolve: true, text: 'No longer matching.' },
    repeated: { reply: true, text: 'Reminder {{.RepeatCount}}' },
  },
  style: 'neutral',
  title: '{{.Rule}}',
  show_labels: true,
  max_lines: 5,
  mentions: ['owner'],
};

const channelScheme: EffectorTargetScheme = {
  name: 'slack-channel',
  valuePattern: '^(#[a-z0-9._-]{1,80}|C[A-Z0-9]{8,})$',
  description: 'A Slack channel, by #name or by channel ID',
  example: 'slack-channel:#platform-alerts',
};
const handleScheme: EffectorTargetScheme = {
  name: 'slack-handle',
  valuePattern: '^[a-z0-9._-]{1,80}$',
  description: 'A Slack username',
  example: 'slack-handle:alice',
};
const userScheme: EffectorTargetScheme = {
  name: 'slack-user',
  valuePattern: '^[UW][A-Z0-9]{8,}$',
  description: 'A Slack member ID',
  example: 'slack-user:U0123ABCDE',
};

/** Accepts slack-channel only; the operator locks `layout` to short. */
export const notifyChannel: EffectorAction = {
  ...slackAction,
  name: 'notify-channel',
  description: 'Short alert to a ccf channel',
  targets: { include: ['slack-channel:#ccf-*'], exclude: [] },
  targetSchemes: [channelScheme, userScheme, handleScheme],
  acceptedSchemes: [channelScheme],
  params: {
    schema: slackParamsSchema,
    defaults: { layout: 'short' },
    locked: ['layout'],
    effectiveDefaults: { ...slackEffectiveDefaults, layout: 'short' },
  },
};

/** Accepts slack-handle only; nothing locked. */
export const notifyOwner: EffectorAction = {
  ...slackAction,
  name: 'notify-owner',
  description: 'DM the owner',
  targets: { include: ['slack-handle:*'], exclude: [] },
  targetSchemes: [channelScheme, userScheme, handleScheme],
  acceptedSchemes: [handleScheme],
  params: {
    schema: slackParamsSchema,
    defaults: { layout: 'detailed' },
    locked: [],
    effectiveDefaults: { ...slackEffectiveDefaults, layout: 'detailed' },
  },
};
