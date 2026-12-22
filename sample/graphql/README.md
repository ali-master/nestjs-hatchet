# GraphQL and Hatchet

Use one [resolver](app.ts) with Apollo on Express or Fastify, or with Mercurius on Fastify. The API submits a named workflow and returns its run ID. A separate [worker](../src/greeting.workflow.ts) executes the tasks.

## Run locally

Run all commands from the repository root. Start the local worker in the first terminal.

```sh
npm ci
npm run test:graphql
npm run sample:local
```

`npm run test:graphql` builds the library, installs the sample's dependencies from its own lockfile and tests all three server configurations. Repeat it after changing library code to refresh the local package copy. The HTTP tests use a test client and require no token.

In the second terminal, start **one** of these servers. The local wrapper pipes a token to the API process. The module receives the loopback client settings at initialization.

```sh
# Apollo on Express
npm run sample:graphql

# Apollo on Fastify
npm run sample:graphql -- --fastify

# Mercurius on Fastify
npm run sample:graphql -- --mercurius
```

Send a mutation from a third terminal. Set `PORT` on the API process to change the default port.

```sh
curl -sS http://127.0.0.1:3000/graphql \
  -H 'Content-Type: application/json' \
  -d '{"query":"mutation { submitGreeting(name: \"Ada\") }"}'
```

Copy `data.submitGreeting` into the variables below. Query the status again if the worker has not finished yet. A successful run returns `COMPLETED`.

```sh
curl -sS http://127.0.0.1:3000/graphql \
  -H 'Content-Type: application/json' \
  -d '{"query":"query Status($id: ID!) { greetingStatus(id: $id) }","variables":{"id":"YOUR_RUN_ID"}}'
```

The API listens on loopback. Before exposing it, authenticate callers and check ownership of each run. The sample validates UUID syntax only. Use a dedicated test tenant for remote runs.

## Dependencies

The sample installs the local library as a package copy so Nest, GraphQL and the library share a single dependency tree. Nest GraphQL 14 currently declares TypeScript 5.5 or 6 for its optional compiler peer. This example uses TypeScript 6 independently of the library build.

The sample overrides Apollo's transitive `@graphql-tools/utils` range to use 12.1.0, the version used by Nest GraphQL. See [GHSA-c4qx-w738-7hr3](https://github.com/advisories/GHSA-c4qx-w738-7hr3). Recheck the override when upgrading Apollo.
