import { createClient, defineContract, get, post } from '@usevibejs/contract';
import { reactive, ref } from '@usevibejs/ui';
import { describe, expect, it, vi } from 'vitest';
import { useQueryClient } from './client.ts';
import { ApiResultError, fromApiResult, routeQuery } from './contract.ts';
import { dehydrate, hydrate } from './index.ts';
import { optimisticMutation } from './optimistic.ts';
import { createTestClient, deferred, mountQuery, settle } from './test-utils.ts';
import { useInfiniteQuery } from './useInfiniteQuery.ts';
import { useMutation } from './useMutation.ts';
import { useQuery } from './useQuery.ts';

const schema = <T>() => ({
  '~standard': {
    version: 1 as const,
    vendor: 'vibequery-test',
    validate: (value: unknown) => ({ value: value as T }),
    types: undefined as { readonly input: T; readonly output: T } | undefined,
  },
});

const todos = defineContract('/todos', {
  list: get('/', {
    access: 'public',
    query: schema<{ page?: number }>(),
    response: schema<string[]>(),
  }),
  one: get('/:index', {
    access: 'public',
    response: schema<string>(),
    errors: { TODO_NOT_FOUND: 404 },
  }),
  add: post('/', {
    access: 'public',
    body: schema<{ title: string }>(),
    response: schema<string>(),
    errors: { TITLE_EMPTY: 422 },
    invalidates: ['list'],
  }),
});

/** A client whose server keeps the todos in memory and notes each request. */
function createApi() {
  const titles = ['one'];
  const requests: string[] = [];
  const problem = (status: number, code: string) =>
    Response.json(
      { type: 'about:blank', title: code, status, code },
      { status, headers: { 'content-type': 'application/problem+json' } },
    );
  const answer = async (request: Request): Promise<Response> => {
    const { pathname, search } = new URL(request.url);
    requests.push(`${request.method} ${pathname}${search}`);
    if (request.method === 'POST') {
      const { title } = (await request.json()) as { title: string };
      if (title === '') return problem(422, 'TITLE_EMPTY');
      titles.push(title);
      return Response.json(title);
    }
    if (pathname === '/todos') return Response.json(titles);
    const title = titles[Number(pathname.split('/').at(-1))];
    return title === undefined ? problem(404, 'TODO_NOT_FOUND') : Response.json(title);
  };
  const fetch = vi.fn<typeof answer>(answer);
  const api = createClient(todos, { baseUrl: 'https://example.test', fetch });
  const add = (title: string) => api.add({ body: { title } });
  return { add, api, fetch, problem, requests };
}

describe('routeQuery', () => {
  it('reads a route with its own key and types, and follows a reactive input', async () => {
    const { api, requests } = createApi();
    const index = ref(0);
    const mounted = mountQuery(() =>
      useQuery(() => routeQuery(api.one, { params: { index: index.value } })),
    );
    await settle();
    expect(mounted.result.data).toBe('one');
    const { queryKey } = routeQuery(api.one, { params: { index: 0 } });
    expect(queryKey).toEqual(['GET', '/todos/:index', { params: { index: 0 } }]);
    expect(mounted.client.getQueryData(queryKey)).toBe('one');
    index.value = 7;
    await settle();
    expect(requests).toEqual(['GET /todos/0', 'GET /todos/7']);
    expect(mounted.result.error).toBeInstanceOf(ApiResultError);
    expect(mounted.result.error?.code).toBe('TODO_NOT_FOUND');
    mounted.unmount();
  });

  it('keeps the input of each key when a reactive input changes', async () => {
    const { api, requests } = createApi();
    const query = reactive({ page: 1 });
    const { client, unmount } = mountQuery(() => useQuery(routeQuery(api.list, { query })));
    await settle();
    query.page = 2;
    await settle();
    await client.refetchQueries({ type: 'inactive' });
    expect(requests).toEqual(['GET /todos?page=1', 'GET /todos?page=2', 'GET /todos?page=1']);
    unmount();
  });
});

describe('a contract call that makes a read stale', () => {
  it('loads each query of that read again', async () => {
    const { add, api, requests } = createApi();
    const { client, result, unmount } = mountQuery(() => ({
      list: useQuery(routeQuery(api.list)),
      paged: useQuery(routeQuery(api.list, { query: { page: 2 } })),
      ownKey: useQuery({
        queryKey: ['titles'],
        queryFn: async (context) => {
          const { signal } = context;
          const titles = await fromApiResult(api.list({ query: { page: 3 } }, { signal }));
          await api.one({ params: { index: 1 } }, { signal: context.signal });
          return titles;
        },
      }),
      feed: useInfiniteQuery({
        queryKey: ['feed'],
        queryFn: ({ signal }) => fromApiResult(api.list({ query: { page: 4 } }, { signal })),
        initialPageParam: 0,
        getNextPageParam: () => null,
      }),
      other: useQuery(routeQuery(api.one, { params: { index: 0 } })),
    }));
    await client.prefetchQuery(routeQuery(api.list, { query: { page: 5 } }));
    await settle();
    requests.length = 0;
    await Promise.all([add('two'), add('three')]);
    await settle();
    expect(requests).toEqual([
      'POST /todos',
      'POST /todos',
      'GET /todos',
      'GET /todos?page=2',
      'GET /todos?page=3',
      'GET /todos?page=4',
      'GET /todos/1',
    ]);
    expect(result.list.data).toEqual(['one', 'two', 'three']);
    expect(result.ownKey.data).toEqual(['one', 'two', 'three']);
    const unused = client.getQueryState(routeQuery(api.list, { query: { page: 5 } }).queryKey);
    expect(unused?.isInvalidated).toBe(true);
    requests.length = 0;
    await add('');
    await settle();
    expect(requests).toEqual(['POST /todos']);
    unmount();
  });

  it('starts a first load again whose answer may be older', async () => {
    const { add, api, fetch } = createApi();
    const gate = deferred<Response>();
    fetch.mockImplementationOnce(() => gate.promise);
    const { result, unmount } = mountQuery(() => useQuery(routeQuery(api.list)));
    await add('two');
    await settle();
    expect(result.data).toEqual(['one', 'two']);
    gate.resolve(Response.json(['one']));
    await settle();
    expect(result.data).toEqual(['one', 'two']);
    expect(fetch).toHaveBeenCalledTimes(3);
    unmount();
  });

  it('does not start a query again because of a change that its own function makes', async () => {
    const { api, requests } = createApi();
    const { unmount } = mountQuery(() =>
      useQuery({
        queryKey: ['first todo'],
        queryFn: async ({ signal }) => {
          await api.list(undefined, { signal });
          return fromApiResult(api.add({ body: { title: 'two' } }, { signal }));
        },
      }),
    );
    await settle();
    expect(requests).toEqual(['GET /todos', 'POST /todos']);
    unmount();
  });

  it('loads data again that came from the server and was never loaded here', async () => {
    const { add, api, requests } = createApi();
    const server = createTestClient();
    await server.prefetchQuery(routeQuery(api.list));
    const client = createTestClient();
    hydrate(client, JSON.parse(JSON.stringify(dehydrate(server))));
    const { result, unmount } = mountQuery(
      () => useQuery({ ...routeQuery(api.list), staleTime: Infinity }),
      client,
    );
    await settle();
    expect(result.data).toEqual(['one']);
    expect(requests).toEqual(['GET /todos']);
    await add('two');
    await settle();
    expect(result.data).toEqual(['one', 'two']);
    const { queryKey } = routeQuery(api.list);
    expect(server.getQueryState(queryKey)?.isInvalidated).toBe(false);
    unmount();
  });

  it('reaches a client only while an application has it', async () => {
    const { add, api } = createApi();
    const { queryKey } = routeQuery(api.list);
    const first = mountQuery(() => useQuery(routeQuery(api.list)));
    const { client } = first;
    const isStale = () => client.getQueryState(queryKey)?.isInvalidated;
    await settle();
    const second = mountQuery(() => useQueryClient(), client);
    first.unmount();
    await add('two');
    expect(isStale()).toBe(true);
    await client.prefetchQuery(routeQuery(api.list));
    second.unmount();
    await add('three');
    expect(isStale()).toBe(false);
    const third = mountQuery(() => useQueryClient(), client);
    await add('four');
    expect(isStale()).toBe(true);
    third.unmount();
  });

  it('warns about a query whose own call did not get the signal', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { add, api, requests } = createApi();
    const { result, unmount } = mountQuery(() => {
      useQuery(routeQuery(api.list, { query: { page: 2 } }));
      return useQuery({ queryKey: ['titles'], queryFn: () => fromApiResult(api.list()) });
    });
    await settle();
    expect(warn.mock.calls).toEqual([[expect.stringMatching(/\["titles"\].*Use routeQuery\(\)/)]]);
    await add('two');
    await settle();
    expect(requests.slice(2)).toEqual(['POST /todos', 'GET /todos?page=2']);
    expect(result.data).toEqual(['one']);
    warn.mockRestore();
    unmount();
  });
});

describe('a mutation that returns the result of a contract call', () => {
  it('fails with the failure and gives the data of a success', async () => {
    const { add } = createApi();
    const saved: string[] = [];
    const { result, unmount } = mountQuery(() =>
      useMutation({ mutationFn: add, onSuccess: (title) => saved.push(title) }),
    );
    expect(result.mutate('')).toBeUndefined();
    await settle();
    expect(result.isError).toBe(true);
    expect(result.error).toBeInstanceOf(ApiResultError);
    expect(result.error).toMatchObject({ code: 'TITLE_EMPTY', status: 422 });
    await expect(result.mutateAsync('')).rejects.toBeInstanceOf(ApiResultError);
    await expect(result.mutateAsync('two')).resolves.toBe('two');
    expect(result.data).toBe('two');
    expect(saved).toEqual(['two']);
    unmount();
  });

  it('takes an optimistic value back after the failure', async () => {
    const { add, api, fetch, problem } = createApi();
    const gate = deferred<Response>();
    const { queryKey } = routeQuery(api.list);
    const { client, result, unmount } = mountQuery(() => ({
      list: useQuery(routeQuery(api.list)),
      add: useMutation(
        optimisticMutation({
          queryClient: useQueryClient(),
          queryKey,
          mutationFn: add,
          update: (current: string[] | undefined, title) => [...(current ?? []), title],
          invalidate: false,
        }),
      ),
    }));
    await settle();
    fetch.mockImplementationOnce(() => gate.promise);
    result.add.mutate('two');
    await settle();
    expect(result.list.data).toEqual(['one', 'two']);
    gate.resolve(problem(409, 'TITLE_TAKEN'));
    await settle();
    expect(result.add.isError).toBe(true);
    expect(result.list.data).toEqual(['one']);
    expect(client.getQueryState(queryKey)?.isInvalidated).toBe(false);
    unmount();
  });

  it('keeps a value that only looks like a result', async () => {
    const { result, unmount } = mountQuery(() =>
      useMutation({ mutationFn: async () => new Response('saved') }),
    );
    await result.mutateAsync();
    expect(result.data).toBeInstanceOf(Response);
    unmount();
  });
});
