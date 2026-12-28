---
'@usevibejs/query': patch
---

Remove the optimistic value of `optimisticMutation` when the mutation fails and the query had no data before. It stayed on screen as if it was saved. The rollback now also happens when you replace `onError`.
