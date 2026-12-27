# Server rendering

The server renders the data that is in the cache before the render. `useQuery` does not wait there: a
query without data shows its pending state, and the browser loads it.

## The server entry

```ts
import { createApp } from '@usevibejs/ui';
import { renderToStringAsync, type Render } from '@usevibejs/ui/server';
import { QueryClient, createVibeQueryPlugin, dehydrate } from '@usevibejs/query';
import { routeQuery } from '@usevibejs/query/contract';
import App from './App.vibe';

export const render: Render = async ({ request, template, fetch }) => {
  const api = createApi(fetch, new URL('/api', request.url).href);
  const client = new QueryClient();
  await client.prefetchQuery(routeQuery(api.directory.one, { params: { id: 'ada' } }));
  const app = createApp(App).use(createVibeQueryPlugin(client)).provide(API, api);
  return { html: await renderToStringAsync(app, { template, state: dehydrate(client) }) };
};
```

**Create the `QueryClient` in `render`, one for each request.** A client at the top of a module lives
as long as the server, and all visitors share it: the page of one user then shows the data of
another. This is also true for the API client, whose `fetch` sends the cookies of one request.

`dehydrate(client)` copies the cache before the render starts, so load the data before it. When
route guards load queries, wait for them with `await router.isReady()` first.

`prefetchQuery` does not throw. After a failure the page shows the pending state, and the browser
tries again. To answer with another status, use `fetchQuery` and catch its error.

## The browser entry

```ts
import { createApp, hydrateAsync, readServerState } from '@usevibejs/ui';
import { QueryClient, createVibeQueryPlugin, hydrate } from '@usevibejs/query';
import App from './App.vibe';

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
hydrate(client, readServerState());
const app = createApp(App).use(createVibeQueryPlugin(client)).provide(API, createApi());

if (document.querySelector('#app')?.hasChildNodes()) await hydrateAsync(app, '#app');
else app.mount('#app');
```

Fill the cache before the application renders, because the first render has to give the page of the
server. With the default `staleTime` of `0`, each query loads again as soon as it is on the page. A
longer one keeps the data of the server for that time.

A [contract call](./contract.md#change-data) that makes the data of the server stale loads it again,
also when this browser never loaded it. A key that you write yourself does not have this: the client
learns the routes of such a query when it loads.
