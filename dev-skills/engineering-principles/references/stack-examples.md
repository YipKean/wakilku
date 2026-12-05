# Stack examples

How the rules in [SKILL.md](../SKILL.md) look in a Next.js (App Router) project and a Laravel project. The rule is the authority; these are illustrations. Framework APIs move between versions, so confirm a name against the installed version's documentation before relying on it.

Rules that read the same in every stack (`EP-01` to `EP-03`, `EP-09`, `EP-20`, `EP-23` to `EP-25`, `EP-34`, `EP-45` to `EP-48`) have no row.

## Boundaries

| Rule | Next.js | Laravel |
| --- | --- | --- |
| `EP-04` Three layers | `app/**/route.ts`, `page.tsx`, and server actions parse input and call a function in `src/server/` or `src/lib/`. Queries live in one data-access module per entity. | Controllers, commands, jobs, and listeners call a service class in `app/Services/`. Queries live in the model, a query scope, or a repository, not in the controller or a Blade view. |
| `EP-05` One unit per concern | `orders/createOrder.ts`, `orders/refundOrder.ts`. Not `lib/utils.ts` or `orderHelpers.ts`. | `CreateOrder`, `RefundOrder` action or service classes. Not `OrderManager` or `Helper`. |
| `EP-06` Declare dependencies | Everything imported is in `package.json` `dependencies`. An optional integration is read from one config module (`features.search`). | Everything used is in `composer.json` `require`. Optional integrations are read from one config file, never from `env()` scattered through the code. |
| `EP-07` Alias, not location | `@/server/orders` through `tsconfig.json` `paths`. No `../../../`. | Namespaces and container bindings. No `require` by file path. |
| `EP-08` Vendor is read-only | Never edit `node_modules` or generated clients. Wrap the library in your own module. | Never edit `vendor/`. Extend the class, bind your own implementation, or publish the package's config. |

## Hooks

| Rule | Next.js | Laravel |
| --- | --- | --- |
| `EP-10` Guard, flag, delegate | `proxy.ts` (`middleware.ts` before Next.js 16) returns early for paths it does not own, then calls one function. A webhook route verifies the signature, checks the event type, then calls a service. | A listener or observer returns early when the model or event is not its concern, checks the feature flag, then calls a service. |
| `EP-11` Cheapest check first | A path prefix comparison before reading cookies, a session, or the database. Narrow it with its `matcher` config. | Compare the class or a status column before loading relations or reading settings. |
| `EP-12` No query per row | Fetch related rows with one `include`, join, or `IN` query before mapping. | Eager load with `with()`. Turn on `Model::preventLazyLoading()` outside production to catch the rest. |
| `EP-13` One unit per concern | One webhook route per provider. One function per event type. | One listener class per reaction. One observer per model. |
| `EP-14` Prefix with the owner | `billingWebhook`, `searchIndexSubscriber`. Not `handler` or `listener`. | `Billing\Listeners\SendReceipt`. The namespace is the prefix. |

## Wiring

| Rule | Next.js | Laravel |
| --- | --- | --- |
| `EP-15` Declare once, bind by reference | `src/server/events.ts` exports a typed event map (`type AppEvents = { orderPaid: OrderPaid }`) and a typed `emit`, so a wrong name is a compile error. Emitters and subscribers both import it. Route paths and queue names come from one exported constant object. | Events are classes: `OrderPaid::dispatch( $order )` and a listener type-hinting `OrderPaid`. No string event names. Queue and cache names are class constants or config keys. |
| `EP-16` Explicit order | Compose middleware steps in one array in one file, with a comment where order matters. | Set middleware priority in the application bootstrap. Comment why a listener must run before another, or merge them into one. |
| `EP-17` Registration only wires | No database or network calls at module top level. Create clients lazily inside a getter. | `register()` in a service provider only binds. Work that needs other services goes in `boot()`. Heavy work goes inside the bound closure, and a provider that only binds can implement `DeferrableProvider` so it loads on first resolve. |
| `EP-18` Switchable hook | Subscribe behind a config flag in the one file that registers subscribers. | Register the listener or observer inside an `if ( config( 'features.x' ) )` in the provider. |
| `EP-19` Master switch | One `features.billing` value read where the module registers its subscribers; its route handlers return 404 when it is off. | The module's provider registers its routes, listeners, and commands in `boot()` behind one `config( 'features.billing' )` check. Anything auto-discovered or registered elsewhere needs the same check. |

## Extension points

| Rule | Next.js | Laravel |
| --- | --- | --- |
| `EP-21` Settings registry | A config object that modules extend, such as `navItems` or `exportFormats`. | A config array merged by packages (`mergeConfigFrom`), read with `config()`. |
| `EP-21` Declarative metadata | A schema or `static` config on the entity (searchable fields, exported columns) read by one function. | Model properties, PHP attributes, or casts read by one service. |
| `EP-21` Shared base or preset | A factory or wrapper that applies the standard config. | A trait or base model that carries it. |
| `EP-21` Convention path with default | Look up `handlers[ type ] ?? handlers.default` from a folder-backed map. | Resolve a view or class by type name and fall back to `default`. |
| `EP-21` Id-keyed registry | A `Map` filled by `register( id, impl )`, read on first use. | Container bindings or tagged services resolved when needed. |
| `EP-21` Slot | `children`, named props, or a parallel route slot. | Blade component slots and `@stack`. |
| `EP-21` Event | The typed emitter above. | Events and listeners. |
| `EP-22` Registry, not a type list | `exporters[ format ]` from a registered map, not a `switch ( format )` repeated per file. | A tagged collection of exporter classes, not a `match ( $format )` repeated per class. |
| `EP-26` Default, do not overwrite | `const config = { ...defaults, ...userConfig }`: defaults first, so a value that is set wins. | `mergeConfigFrom()` in the package provider's `register()` keeps the application's values over the package defaults, at the first level of the array only. Do not set a shared config key from `boot()`. |

## Writes, side effects, and failure

| Rule | Next.js | Laravel |
| --- | --- | --- |
| `EP-27` One transaction, announce after | The ORM's transaction callback around the dependent writes. No `fetch` inside it. Emit the event after the callback returns. | `DB::transaction()` around the dependent writes. No HTTP call inside it. Dispatch events after it, or have the event implement `ShouldDispatchAfterCommit`. |
| `EP-28` Side effect after commit | Do the write, then schedule the side effect with `after()` or a queue. Catch and log its failure. For anything that must not be lost, write an outbox row in the same transaction and drain it from a scheduled route. | Dispatch the job with `->afterCommit()`, or make the listener implement `ShouldQueueAfterCommit`. Set a retry limit. |
| `EP-29` Idempotent retries | Store the provider's event id with a unique index and skip if seen. | The same, or a unique job key. |
| `EP-30` No silent catch | `catch` logs with context and rethrows unless the caller can truly continue. | Catch a specific exception type and call `report()`. |
| `EP-31` No writes at startup | `instrumentation.ts` and module scope run each time a server instance starts. Schema and seed changes go in migrations. | Providers and `boot()` run on every request or worker start. Schema and data changes go in migrations and Artisan commands. |
| `EP-32` Data change as a migration | A migration file run by the ORM's migration tool, which records what has run. Not a check in `instrumentation.ts`. | A migration, or an Artisan command run once at deploy. Not a check in a provider's `boot()`. |
| `EP-33` No maximum plus one | An identity or sequence column. For a number per tenant, a unique index on the tenant and the number, and a retry on conflict. | `$table->id()` or a database sequence. For a number per tenant, a unique index on both columns and a retry on the unique-constraint error. |
| `EP-35` No per-request shared state | A module-level variable is shared by every request on a warm instance. Keep request data in function arguments or a per-request cache. | Under a long-running worker, singletons and static properties survive between requests. Keep request data out of them. |
| `EP-36` Cache keys | One function builds the key or tag from every argument that changes the result. Clear with `revalidateTag()`, passing the tag from that same function. | `Cache::remember()` and `Cache::forget()` both take the key from one function, such as `ordersKey( $tenantId, $status )`. |

## Trust boundaries

| Rule | Next.js | Laravel |
| --- | --- | --- |
| `EP-37` Authorize at the entry point | Every route handler and server action checks the session itself. A server action is a public POST endpoint; hiding the button protects nothing. | A policy or gate call in the controller or form request, and the result stops the action. |
| `EP-38` Ownership of ids | Query with the id and the user id together. | Scope through the relation: `$user->orders()->findOrFail( $id )`. |
| `EP-39` Permission from the record | Load the record first, then decide from `record.type` and `record.ownerId`. Never from `searchParams` or the body. | `Gate::authorize( 'cancel', $queueItem )`: the policy receives the loaded model and decides from its fields, not from `$request->input( 'type' )`. |
| `EP-40` Permissions defined and granted | One exported permissions map. Checks import its constants; no string literals. | Every ability passed to `Gate::authorize()` or `can()` has a policy method or a `Gate::define()`. An ability nobody defined is denied. |
| `EP-41` Allow-list input | Parse with a schema and pass only the parsed object on. | Use the form request's `validated()` data and `$fillable`. Never `$request->all()` into a model. |
| `EP-42` No raw request values | JSX escapes text; use `dangerouslySetInnerHTML` only with sanitized HTML. Use the ORM or parameters for values, and pick sort columns from a fixed map. | `{{ }}` escapes; `{!! !!}` only for HTML you built. Values are bound, but a column name passed to `orderBy()` is not, so take it from a fixed list. |
| `EP-43` Explicit context | Pass `userId` and `tenantId` as arguments to server functions. | Pass the user or tenant into the service. Do not call `auth()` deep inside shared code. |
| `EP-44` Secrets | Server-only env vars. Only values meant for the browser carry the public prefix. | `.env` read through config files. |
