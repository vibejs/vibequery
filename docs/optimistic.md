# Optimistic updates

`optimisticMutation` builds the callbacks for a cache update that should appear before the server
answers.

```ts
const add = useMutation(
  optimisticMutation({
    queryClient: client,
    queryKey: ['todos'],
    mutationFn: createTodo,
    update: (current: Todo[] | undefined, title) => [
      ...(current ?? []),
      { id: -1, title, done: false },
    ],
  }),
);
```

`onMutate` cancels matching fetches, snapshots `getQueryData`, writes `update(current, variables)`,
and returns `{ previous, queryKey }`. When the mutation fails, the snapshot is written back. A query
that had no data yet is reset instead: `data` is `undefined` again, and a visible query starts to
load. `onSettled` invalidates the key unless `invalidate: false`.

To add your own `onError`, spread the options. The rollback stays, and runs after your callback:

```ts
const add = useMutation({
  ...optimisticMutation({
    queryClient: client,
    queryKey: ['todos'],
    mutationFn: createTodo,
    update: (current: Todo[] | undefined, title) => [
      ...(current ?? []),
      { id: -1, title, done: false },
    ],
  }),
  onError: (error) => showToast(error.message),
});
```

When `mutationFn` calls a contract route whose `invalidates` names the query, pass
`invalidate: false`. The client loads the query again after the call, and a second invalidation would
only start that load over.

Your own `onSettled` replaces the invalidation. The rollback stays, unless you replace both.

`queryKey` may be an array or a function of the variables. The snapshot is the value at the start
of `onMutate`. A later invalidation refetches the server value, which replaces the optimistic row
when the mutation succeeds.

Call `optimisticMutation` anywhere. It closes over the client and does not need a component scope.
The `useMutation` call still does.
