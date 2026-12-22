# Nest integration recipes

These examples use the public package. Build the library before compiling `sample/src/features`.

## Named connections

Set `name` on forRoot or forRootAsync (outside the factory). Match it with `connection` on standalone tasks, workflows and forFeature. Each root has independent worker assignments. Use unique names. Inject named services with `connectionToken(HatchetResources, name)` or `@InjectHatchet(name)`. Unnamed declarations stay with the default root.

[Sample](../sample/src/features/connections.ts) · [Tests](../tests/connections.spec.ts)
