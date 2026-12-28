---
'@usevibejs/query': patch
---

Do not run a `watchEffect` again because it called `mutate()`, `refetch()` or a method of the `QueryClient`. Such an effect started itself without end.
