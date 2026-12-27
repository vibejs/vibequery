---
'@usevibejs/query': patch
---

Read the refs and getters in a query key everywhere:

- A getter inside a key, as in `['user', () => props.id]`, is part of the key. Before, all ids shared one cache entry. A function with a parameter in a key is an error.
- `QueryClient` and `QueryCache` find a query by a key with refs, so `client.invalidateQueries({ queryKey: ['user', id] })` works when `id` is a ref.
- The types accept `queryKey: () => ['user', id.value]`, and `client.fetchQuery()` accepts the result of `queryOptions()`.
