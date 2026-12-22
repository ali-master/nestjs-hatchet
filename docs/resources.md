# Hatchet resources in Nest

Import `HatchetModule.forRoot()` once and inject `HatchetResources`. A producer can read activity and manage tenant resources without starting workers. See the [complete Nest example](../sample/src/basic/overview.ts) and the [method reference](#method-reference).

## Read activity

The following fragments use `resources` for the injected instance. The runs client accepts dates. The metrics and tenant log endpoints accept ISO timestamps.

```ts
const hour = new Date(Date.now() - 3_600_000);
const since = hour.toISOString();
const { statuses, queues } = await resources.overview({ since });
const runs = await resources.runs.list({ since: hour, limit: 10 });
const logs = await resources.activity.logs({ since, search: 'retry', limit: 20 });
const topics = await resources.activity.topics({ limit: 10 });
```

`overview` requests status totals and a live queue snapshot concurrently. Only status totals use the supplied window. If either call fails, the error propagates. Call `metrics.getTaskStatusMetrics` and `metrics.getQueueMetrics` separately when only one permission is available.

Use `logs.list(taskRunId)` for one task. Use `activity.runEvents(workflowRunId)`, `activity.timings(workflowRunId)` and `activity.trace(query)` for execution details. `activity.taskMetrics` and `activity.logMetrics` return time series. Event discovery uses `activity.eventKeys()` and `activity.event(eventId)`. Newly received events may take a moment to appear.

## Manage triggers

```ts
await resources.events.push('user:created', { name: 'Sam' });
const jobs = await resources.crons.list({ limit: 10 });
const scheduled = await resources.schedules.list({ limit: 10 });
```

[Scheduling](../sample/src/advanced/scheduling.ts) shows how to create and remove both trigger types. `triggers.updateCron(id, { enabled: false })` changes a cron's state. Read it back with `crons.get(id)`. `triggers.triggerCron(id)` and `triggers.triggerSchedule(id)` immediately enqueue work. Replaying events with `triggers.replayEvents({ eventIds })` can repeat side effects.

Use `webhooks.create` to configure the event key expression and source authentication. `triggers.receiveWebhook(name, payload, options)` submits a delivery with the configured source headers. The [local integration test](../tests/resources.live.spec.ts) registers a temporary API-key webhook and checks the resulting event.

## Manage a tenant

```ts
const tenant = await resources.tenants.current();
const policy = await resources.settings.policy();
const flags = await resources.settings.entitlements();
const alerts = await resources.settings.alerts();
```

- `settings` supports member and invitation management, API tokens, alert email groups, SNS subscriptions and Slack webhook listing and removal. Tenant-wide changes use `tenants.update`. A successful read does not imply write access.
- `tenants.memberships` and `tenants.invitations` refer to the authenticated user. `tenants.create`, `accept` and `reject` do not switch the application's client to another tenant. Configure a separate client for a different tenant.
- `sandboxes` manages provider registrations and provider events. Use [the sandbox entry point](cloud-testing.md#sandboxes) to run code in a workspace. Use [endpoints](serverless.md) for serverless deployments.

## Credentials and request options

The SDK authenticates ordinary requests with the configured tenant token. [Hatchet token capabilities](https://docs.hatchet.run/v1/api-tokens) and user roles govern access. An admin or owner session is required for API token administration.

The generated REST operations under `activity`, `triggers`, `settings`, `tenants` and `sandboxes` bind the configured tenant where required and return the response body. Their last argument accepts SDK request options, including an abort signal. For a session-only operation on a trusted engine, supply an authorized session on that request alone.

```ts
const memberships = await resources.tenants.memberships({
  headers: { Cookie: sessionCookie, Origin: engineOrigin, Authorization: null },
  maxRedirects: 0,
});
```

Keep the session cookie on the server. Derive the origin from trusted engine configuration. Never forward arbitrary incoming headers or request options. A 401 or 403 propagates to the caller. The integration does not retry with more privileges.

## What the tests cover

`npm run test:local` reads dashboard data and runs workers against the development engine. `npm run test:labs` creates a disposable tenant environment to test writes, provider registration, session reads and stream delivery. The [test guide](cloud-testing.md) lists Cloud credentials, feature flags, external dependencies and cleanup behavior.

## Method reference

Each group starts at an injected `HatchetResources` instance. For example, the `runs` group and `get` operation mean `resources.runs.get(runId)`. The SDK clients retain their original return types. The additional REST groups return response bodies. Use the installed package's TypeScript declarations to inspect payloads and pagination.

### Activity and observability

| Group | Operations | Use |
| --- | --- | --- |
| Root | `overview` | Status counts for a window and current queue metrics |
| `metrics` | `getTaskStatusMetrics`, `getQueueMetrics`, `getTaskStats`, `scrapePrometheusMetrics` | Totals, queue depth, task statistics and monitoring |
| `runs` | `get`, `get_status`, `getDetails`, `list`, `runRef`, `getTaskExternalId` | Locate runs, references and task identifiers |
| `runs` | `cancel`, `replay`, `restoreTask`, `branchDurableTask`, `subscribeToStream` | Control execution, recover a task or follow its output |
| `events` | `push`, `bulkPush`, `list`, `putLog`, `putStream` | Submit events and send log or stream data |
| `logs` | `list` | Read lines for a task run |
| `streams` | `publish`, `topicMetadata`, `events`, `subscribe`, `reset` | [Publish and follow durable topics](recipes.md#streams) |
| `activity` | `runCount`, `runEvents`, `timings`, `trace`, `taskMetrics` | Investigate workflow runs and trace performance |
| `activity` | `event`, `eventKeys`, `logs`, `logMetrics`, `topics`, `streamPayload` | Inspect tenant events, logs and stream contents |

### Triggers and execution

| Group | Operations | Use |
| --- | --- | --- |
| `schedules` | `create`, `get`, `list`, `update`, `delete`, `bulkUpdate`, `bulkDelete` | One-time scheduled runs |
| `crons` | `create`, `get`, `list`, `delete` | Recurring runs |
| `webhooks` | `create`, `get`, `list`, `update`, `delete` | Configure incoming sources |
| `triggers` | `receiveWebhook`, `replayEvents`, `cancelEvents`, `triggerSchedule`, `triggerCron`, `updateCron` | Submit deliveries, change pending work and trigger jobs |
| `workflows` | `getWorkflowIdFromName`, `get`, `list`, `pause`, `unpause`, `delete` | Inspect and control registered workflows |
| `activity` | `workflowVersion`, `workflowMetrics`, `workerCount` | Review a definition and its capacity |
| `workers` | `get`, `list`, `isPaused`, `pause`, `unpause` | Manage remote workers by ID |
| `rateLimits` | `upsert`, `list`, `pause` | [Define or pause a shared limit](recipes.md#rate-limits). Remove it with `resources.deleteRateLimit(key)`. |
| `filters` | `create`, `get`, `list`, `update`, `delete` | Maintain event routing filters |
| `endpoints` | `create`, `get`, `list`, `update`, `delete`, `events` | [Serverless deployment registration](serverless.md#register-a-deployment) |
| `sandboxes` | `create`, `get`, `list`, `update`, `delete`, `events` | Sandbox provider registration and events |

### Tenants and administration

| Group | Operations | Use |
| --- | --- | --- |
| `tenants` | `current`, `update`, `create`, `memberships`, `invitations`, `accept`, `reject` | Tenant details and the current user's memberships |
| `settings` | `policy`, `entitlements`, `updateEntitlements`, `alerts` | Resource policy, feature access and alert settings |
| `settings` | `roles`, `members`, `updateMember`, `removeMember` | Role and membership administration |
| `settings` | `invites`, `invite`, `updateInvite`, `deleteInvite` | Invitations issued by the tenant |
| `settings` | `tokens`, `capabilities`, `createToken`, `revokeToken` | API credentials and access scopes |
| `settings` | `emailGroups`, `createEmailGroup`, `updateEmailGroup`, `deleteEmailGroup` | Alert recipients |
| `settings` | `slackWebhooks`, `deleteSlackWebhook`, `sns`, `createSns`, `deleteSns` | Slack webhooks and SNS subscriptions |

Use [the live resource tests](../tests/resources.live.spec.ts) for working webhook, filter and rate-limit examples that clean up after themselves. Treat replay, cancellation, credential revocation and deletion as administrative actions. Verify the target tenant and IDs first.
