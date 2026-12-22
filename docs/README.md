# Hatchet for NestJS · Guides

[Install and run your first task](../README.md#install) · [API reference](api.md) · [Examples](../sample/README.md)

[Browse all integration recipes](features.md) for a sample and test for each feature. Start with the [offline demo](../sample/src/features/demo.ts) or [inspect a workflow](features.md#inspection-cli).

## Choose a process

| Your application | Register | Next step |
| --- | --- | --- |
| API, job producer or dashboard | `HatchetModule.forRoot({ config })` | [Queue a run](../README.md#queue-work-from-a-service) or [inspect activity](resources.md) |
| Always-on worker | Add `workers` and decorated providers | [Define workflows](workflows.md) and [manage workers](workers.md) |
| Service with credentials supplied by Nest | `HatchetModule.forRootAsync(...)` | [Configure the connection](configuration.md) |
| Feature with native SDK declarations | `HatchetModule.forFeature(...)` alongside a root | [Inject a native workflow](workflows.md#feature-modules-and-native-definitions) |
| Signed HTTP or Fetch endpoint | `HatchetServerlessModule` and selected workflows | [Serverless delivery](serverless.md) |
| Application that executes code in a sandbox | Provide `HatchetSandbox` alongside a root | [Create a temporary workspace](cloud-testing.md#sandboxes) |

## Find a guide

- **Connect** — [Host and port precedence](configuration.md), [Docker Compose](local-development.md), [Nest transports](nest-platforms.md).
- **Execute** — [Decorators and dependency injection](workflows.md), [retries, batches, rate limits, waits and dynamic DAGs](recipes.md), [scheduling](resources.md#manage-triggers).
- **Operate** — [Worker readiness and shutdown](workers.md), [dashboard methods](resources.md#method-reference), [permissions](resources.md#credentials-and-request-options).
- **Verify** — [Offline handler tests and common errors](testing.md), [local and opt-in Cloud integration tests](cloud-testing.md).
- **Contribute** — [Development workflow](../CONTRIBUTING.md), [logo files and social preview](brand.md).

The references describe the public exports of `@usex/nestjs-hatchet` 0.2.0. SDK examples target the project's pinned development version, `@hatchet-dev/typescript-sdk` 1.52.0. The installed SDK declarations determine the exact payloads and available native methods.
