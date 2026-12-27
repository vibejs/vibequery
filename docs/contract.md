# vibe.js contract clients

A call of the `@usevibejs/contract` client never throws. It resolves to `{ ok: true, data }` or
`{ ok: false, error }`. `@usevibejs/query/contract` connects these calls to queries.

## Read a route

```ts
import { routeQuery } from '@usevibejs/query/contract';

const profile = useQuery(() => routeQuery(api.directory.one, { params: { id: id.value } }));
```

`routeQuery(call, input)` returns the options of a query: the key `[method, path, input]`, a function
that calls the route with the signal of the query, and the types of the data and the error. The
getter makes the query follow `id`.

A failed call makes the query fail with an `ApiResultError`. Its `code` is typed: one of the codes
that the route declares, or a code of the client such as `NETWORK_ERROR`. `message` is the `detail`
or the `title` of the problem, and `status`, `problem` and `response` hold the rest.

Other options go next to it, and the client takes the same options:

```ts
import { routeQuery } from '@usevibejs/query/contract';

const profile = useQuery(() => ({
  ...routeQuery(api.directory.one, { params: { id: id.value } }),
  enabled: id.value !== '',
}));
await client.prefetchQuery(routeQuery(api.directory.one, { params: { id: 'ada' } }));
```

## Change data

A mutation function may return the result of a call. A failure makes the mutation fail with an
`ApiResultError`, and a success gives its `data`:

```ts
const rename = useMutation({
  mutationFn: (name: string) => api.directory.rename({ params: { id: id.value }, body: { name } }),
});
```

`rename` needs no `invalidateQueries`, because the contract names the reads that it makes stale:

```ts
import { defineContract, get, patch } from '@usevibejs/contract';
import * as v from 'valibot';

const Profile = v.object({ id: v.string(), name: v.string() });

export const directory = defineContract('/directory', {
  one: get('/:id', { access: 'public', response: Profile }),
  rename: patch('/:id', {
    access: 'public',
    body: v.object({ name: v.string() }),
    response: Profile,
    invalidates: ['one'],
  }),
});
```

After each successful call of a route, in a mutation or outside one, the `QueryClient` marks the
queries of its `invalidates` as stale. Queries on the page load again at once, the others when they
are used next. This works for the calls of one API client: another tab or another user does not
notice the change.

The new load does not hold the mutation back. To keep a mutation pending until the page shows the
new data, return `client.invalidateQueries({ queryKey: ['GET', '/directory/:id'] })` from its
`onSuccess`.

## Your own query function

An infinite query, or a query that makes several calls, needs a function of its own. Open each result
with `fromApiResult`, and give `signal` to each call:

```ts
import { fromApiResult } from '@usevibejs/query/contract';

const pair = useQuery({
  queryKey: ['pair', id],
  queryFn: ({ signal }) =>
    Promise.all([
      fromApiResult(api.directory.one({ params: { id: 'ada' } }, { signal })),
      fromApiResult(api.directory.one({ params: { id: id.value } }, { signal })),
    ]),
});
```

The signal tells the client which routes the query reads, so `invalidates` works with any key. The
client does not see a call without the signal. In development it warns about such a query with
`QUERY006`.

`fromApiResult` returns the success data and preserves its type. `unwrapApiResult` does the same step
synchronously. Both accept an `ApiResult` structurally, without a contract client. The main entry
does not import `@usevibejs/contract`, so an application that only uses `fetch` does not need it.
