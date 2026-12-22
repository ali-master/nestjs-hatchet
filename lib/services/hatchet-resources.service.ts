import type { Api } from '@hatchet-dev/typescript-sdk/clients/rest';
import { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import { Injectable } from '@nestjs/common';
import { HatchetEndpoints } from './hatchet-endpoints.service.js';

/** Unwrap a generated SDK request without dropping its typed options or errors. */
function body<Args extends unknown[], T>(
  request: (...args: Args) => Promise<{ data: T }>,
) {
  return async (...args: Args): Promise<T> => (await request(...args)).data;
}

/** Bind routes whose first argument is the configured tenant ID. */
function scoped<Args extends unknown[], T>(
  tenant: string,
  request: (tenant: string, ...args: Args) => Promise<{ data: T }>,
) {
  return body((...args: Args) => request(tenant, ...args));
}

/** Access Hatchet dashboard resources through the application's configured client. */
@Injectable()
export class HatchetResources {
  constructor(
    private readonly client: HatchetClient,
    readonly endpoints: HatchetEndpoints,
  ) {}

  /** Fetch task counts for a time window alongside the current queue snapshot. */
  async overview(query: Parameters<Api['v1TaskListStatusMetrics']>[1]) {
    const [statuses, queues] = await Promise.all([
      this.metrics.getTaskStatusMetrics(query),
      this.metrics.getQueueMetrics(),
    ]);
    return { statuses, queues };
  }

  /** Inspect, cancel, replay and restore runs. */
  get runs(): HatchetClient['runs'] {
    return this.client.runs;
  }

  /** Publish single or bulk events and inspect event history. */
  get events(): HatchetClient['events'] {
    return this.client.events;
  }

  /** Read logs for an individual task run. */
  get logs(): HatchetClient['logs'] {
    return this.client.logs;
  }

  /** Publish and subscribe to durable stream topics. */
  get streams(): HatchetClient['streams'] {
    return this.client.streams;
  }

  /** Manage one-off scheduled runs. */
  get schedules(): HatchetClient['schedules'] {
    return this.client.schedules;
  }

  /** Manage recurring workflow triggers. */
  get crons(): HatchetClient['crons'] {
    return this.client.crons;
  }

  /** Register and manage incoming webhooks. */
  get webhooks(): HatchetClient['webhooks'] {
    return this.client.webhooks;
  }

  /** Inspect workers and control polling. */
  get workers(): HatchetClient['workers'] {
    return this.client.workers;
  }

  /** Find, pause or delete registered workflows. */
  get workflows(): HatchetClient['workflows'] {
    return this.client.workflows;
  }

  /** List, pause and upsert tenant rate limits. */
  get rateLimits(): HatchetClient['ratelimits'] {
    return this.client.ratelimits;
  }

  /** Manage event filters for workflows. */
  get filters(): HatchetClient['filters'] {
    return this.client.filters;
  }

  /** Query individual metrics or export Prometheus data. */
  get metrics(): HatchetClient['metrics'] {
    return this.client.metrics;
  }

  /** Remove a rate limit by key. */
  async deleteRateLimit(key: string): Promise<void> {
    await this.client.api.rateLimitDelete(this.client.tenantId, { key });
  }

  /** Read run history, events, tenant logs and stream topics beyond individual tasks. */
  get activity() {
    const { api, tenantId } = this.client;
    return {
      workflowVersion: body(api.workflowVersionGet),
      workflowMetrics: body(api.workflowGetMetrics),
      workerCount: scoped(tenantId, api.workflowGetWorkersCount),
      runCount: scoped(tenantId, api.v1WorkflowRunCountGet),
      runEvents: body(api.v1WorkflowRunTaskEventsList),
      timings: body(api.v1WorkflowRunGetTimings),
      trace: scoped(tenantId, api.v1ObservabilityGetTrace),
      taskMetrics: scoped(tenantId, api.v1TaskGetPointMetrics),
      event: scoped(tenantId, api.v1EventGet),
      eventKeys: scoped(tenantId, api.v1EventKeyList),
      logs: scoped(tenantId, api.v1TenantLogLineList),
      logMetrics: scoped(tenantId, api.v1TenantLogLineGetPointMetrics),
      topics: scoped(tenantId, api.v1StreamTopicList),
      streamPayload: scoped(tenantId, api.v1StreamPayloadGet),
    };
  }

  /** Replay events or run a scheduled job immediately. */
  get triggers() {
    const { api, tenantId } = this.client;
    return {
      receiveWebhook: scoped(tenantId, api.v1WebhookReceive),
      replayEvents: scoped(tenantId, api.eventUpdateReplay),
      cancelEvents: scoped(tenantId, api.eventUpdateCancel),
      triggerSchedule: scoped(tenantId, api.workflowScheduledTrigger),
      triggerCron: scoped(tenantId, api.workflowCronTrigger),
      updateCron: scoped(tenantId, api.workflowCronUpdate),
    };
  }

  /** Configure sandbox providers independently of the optional sandbox runtime. */
  get sandboxes() {
    const { api, tenantId } = this.client;
    return {
      list: scoped(tenantId, api.v1SandboxProviderList),
      create: scoped(tenantId, api.v1SandboxProviderCreate),
      get: body(api.v1SandboxProviderGet),
      update: body(api.v1SandboxProviderUpdate),
      delete: body(api.v1SandboxProviderDelete),
      events: body(api.v1SandboxProviderEventsList),
    };
  }

  /** Manage tenant policies, access and notifications with the caller’s permissions. */
  get settings() {
    const { api, tenantId } = this.client;
    return {
      policy: scoped(tenantId, api.tenantResourcePolicyGet),
      entitlements: scoped(tenantId, api.tenantEntitlementsGet),
      updateEntitlements: scoped(tenantId, api.tenantEntitlementsUpdate),
      alerts: scoped(tenantId, api.tenantAlertingSettingsGet),
      roles: scoped(tenantId, api.tenantRoleList),
      members: scoped(tenantId, api.tenantMemberList),
      updateMember: scoped(tenantId, api.tenantMemberUpdate),
      removeMember: scoped(tenantId, api.tenantMemberDelete),
      invites: scoped(tenantId, api.tenantInviteList),
      invite: scoped(tenantId, api.tenantInviteCreate),
      updateInvite: scoped(tenantId, api.tenantInviteUpdate),
      deleteInvite: scoped(tenantId, api.tenantInviteDelete),
      tokens: scoped(tenantId, api.apiTokenList),
      capabilities: scoped(tenantId, api.apiTokenCapabilityList),
      createToken: scoped(tenantId, api.apiTokenCreate),
      revokeToken: body(api.apiTokenUpdateRevoke),
      emailGroups: scoped(tenantId, api.alertEmailGroupList),
      createEmailGroup: scoped(tenantId, api.alertEmailGroupCreate),
      updateEmailGroup: body(api.alertEmailGroupUpdate),
      deleteEmailGroup: body(api.alertEmailGroupDelete),
      slackWebhooks: scoped(tenantId, api.slackWebhookList),
      deleteSlackWebhook: body(api.slackWebhookDelete),
      sns: scoped(tenantId, api.snsList),
      createSns: scoped(tenantId, api.snsCreate),
      deleteSns: body(api.snsDelete),
    };
  }

  /** Manage the current tenant and the authenticated user’s memberships. */
  get tenants() {
    const { api, tenantId } = this.client;
    return {
      current: scoped(tenantId, api.tenantGet),
      update: scoped(tenantId, api.tenantUpdate),
      memberships: body(api.tenantMembershipsList),
      create: body(api.tenantCreate),
      invitations: body(api.userListTenantInvites),
      accept: body(api.tenantInviteAccept),
      reject: body(api.tenantInviteReject),
    };
  }
}
