# Mutations

```ts
const save = useMutation({
  mutationKey: ['save-user'],
  mutationFn: async (input: { name: string }) => updateUser(input),
  onSuccess: () => client.invalidateQueries({ queryKey: ['user'] }),
});

save.mutate({ name: 'Ada' });
await save.mutateAsync({ name: 'Ada' });
```

`mutationFn` may return a value or a promise. It may also return the result of a
[contract call](./contract.md#change-data): a failure makes the mutation fail, and `data` is the data
of a success.

`mutate` starts the mutation and returns nothing. A failure is in `error` and does not throw.
`mutateAsync` returns a promise with the data, which rejects when the mutation fails: catch it.

The result reports `idle`, `pending`, `success`, and `error`, plus `variables`, `data`, `error`,
`failureCount`, and `isPaused`. `reset()` returns it to `idle`.

The observer follows the latest `mutate()` call. Earlier calls still settle their own promises, and
`useIsMutating()` counts every pending mutation in the cache.

`retry` and `retryDelay` schedule retries the same way they do for queries. `mutationKey` may be an
array, a ref, or a zero-argument getter.

Unmounting disposes the observer. It does not cancel a mutation that has already started.
