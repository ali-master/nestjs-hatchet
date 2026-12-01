import type {
  APIContracts,
  Api,
} from '@hatchet-dev/typescript-sdk/clients/rest';
import { HatchetClient } from '@hatchet-dev/typescript-sdk/v1';
import { Injectable } from '@nestjs/common';

/** Reject malformed endpoint URLs before sending a signing secret to the API. */
function validateEndpoint(
  input: APIContracts.V1UpdateServerlessEndpointRequest,
) {
  for (const address of [input.healthcheckUrl, input.triggerUrl]) {
    if (address === undefined) continue;
    const url = URL.parse(address);
    if (
      !url ||
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      url.hash
    )
      throw new Error(
        'Endpoint URLs require HTTPS on port 443 without credentials or fragments',
      );
  }
  if (
    input.signingSecret !== undefined &&
    input.signingSecret.trim().length < 32
  )
    throw new Error(
      'The endpoint signing secret must contain at least 32 characters',
    );
}

/** Manage serverless registrations using the configured Hatchet tenant and API. */
@Injectable()
export class HatchetEndpoints {
  constructor(private readonly client: HatchetClient) {}

  /** Page through the tenant's registered endpoints. */
  async list(
    query?: Parameters<Api['v1ServerlessEndpointList']>[1],
  ): Promise<APIContracts.V1ServerlessEndpointList> {
    return (
      await this.client.api.v1ServerlessEndpointList(
        this.client.tenantId,
        query,
      )
    ).data;
  }

  /** Register an existing HTTPS deployment with the operator. */
  async create(
    input: APIContracts.V1CreateServerlessEndpointRequest,
  ): Promise<APIContracts.V1ServerlessEndpoint> {
    validateEndpoint(input);
    return (
      await this.client.api.v1ServerlessEndpointCreate(
        this.client.tenantId,
        input,
      )
    ).data;
  }

  /** Read the endpoint configuration and last reported health. */
  async get(id: string): Promise<APIContracts.V1ServerlessEndpoint> {
    return (await this.client.api.v1ServerlessEndpointGet(id)).data;
  }

  /** Change delivery settings or rotate a write-only signing secret. */
  async update(
    id: string,
    changes: APIContracts.V1UpdateServerlessEndpointRequest,
  ): Promise<APIContracts.V1ServerlessEndpoint> {
    validateEndpoint(changes);
    return (await this.client.api.v1ServerlessEndpointUpdate(id, changes)).data;
  }

  /** List operator events for diagnosing discovery and delivery errors. */
  async events(
    id: string,
    query?: Parameters<Api['v1ServerlessEndpointEventList']>[1],
  ): Promise<APIContracts.V1ServerlessEndpointEventList> {
    return (await this.client.api.v1ServerlessEndpointEventList(id, query))
      .data;
  }

  /** Unregister an endpoint without touching its hosting provider. */
  async delete(id: string): Promise<void> {
    await this.client.api.v1ServerlessEndpointDelete(id);
  }
}
