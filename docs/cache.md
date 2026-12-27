# Cache

`QueryClient` is the client of Query Core. Its keys may hold refs and getters, as in `useQuery`. Use it
for imperative work:

```ts
await client.prefetchQuery({
  queryKey: ['user', id.value],
  queryFn: ({ signal }) => fetchUser(id.value, signal),
});
client.setQueryData(['user', id.value], next);
await client.invalidateQueries({ queryKey: ['user'] });
await client.cancelQueries({ queryKey: ['user', id.value] });
const data = client.getQueryData(['user', id.value]);
```

`invalidateQueries` marks matching queries stale and refetches the active ones.
`cancelQueries` aborts an in-flight fetch when the query function read `context.signal`.
`prefetchQuery` writes the cache without an observer. A later `useQuery` with the same key reuses
that value and refetches when it is stale.

`staleTime` keeps a successful result fresh so focus, mount, and a new observer do not refetch.
`gcTime` removes an unused entry after the last observer unsubscribes. Both are disabled while
Query Core treats the environment as a server. Tests in this repository force
`environmentManager.setIsServer(() => false)` because Node evaluates that flag at import time.

`dehydrate` and `hydrate` pass the cache of a [server render](./server-rendering.md) to the browser.
Focus and online
state are process-wide managers from Query Core. Reset them between tests if a test changes them.

Import `QueryClient` and `QueryCache` from `@usevibejs/query`. Those of `@tanstack/query-core` do not
read refs in keys, and a second copy of that package would make `instanceof` checks fail.
