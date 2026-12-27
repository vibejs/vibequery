---
'@usevibejs/query': minor
---

Add `routeQuery(call, input)` to `@usevibejs/query/contract`. It gives a query the key, the function, and the types of a contract route, with typed error codes.

A contract call whose route names another route in `invalidates` now loads the queries of that route again, without `client.invalidateQueries()`. This also works for your own `queryFn` when it passes its `signal` to the call. In development, a query whose call did not get the signal causes a warning.
