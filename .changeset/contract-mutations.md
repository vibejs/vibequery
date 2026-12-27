---
'@usevibejs/query': minor
---

Open the result of a contract call in a mutation. `mutationFn: () => api.todos.add(input)` now fails with `ApiResultError` when the call fails, and `data` is the data of a success. Before, `{ ok: false }` counted as a success. `fromApiResult` in a `mutationFn` still works and is no longer needed.

`mutate` returns nothing and no longer rejects: read the failure from `error`. `mutateAsync` returns the promise.
