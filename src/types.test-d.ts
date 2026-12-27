import { createClient, defineContract, get, post } from '@usevibejs/contract';
import { routeQuery } from './contract.ts';
import {
  QueryClient,
  queryOptions,
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
} from './index.ts';

const selected = useQuery({
  queryKey: ['user'] as const,
  queryFn: async () => ({ id: 1, name: 'Ada' }),
  select: (user) => user.name,
});
const name: string | undefined = selected.data;

const seeded = useQuery({
  queryKey: ['n'] as const,
  queryFn: async () => 1,
  initialData: 0,
});
const ready: number = seeded.data;

const named = queryOptions({
  queryKey: ['user'] as const,
  queryFn: async () => ({ id: 1 }),
});
const fromOptions = useQuery(named);
const id: number | undefined = fromOptions.data?.id;
const fetched: Promise<{ id: number }> = new QueryClient().fetchQuery(named);

const fromGetter = useQuery({
  queryKey: () => ['user', id],
  queryFn: async () => 1,
});
const count: number | undefined = fromGetter.data;

const skipped = useQuery({
  queryKey: ['skipped'] as const,
  queryFn: skipToken,
});
const skippedData: unknown = skipped.data;

const mutation = useMutation({
  mutationFn: async (title: string) => ({ title }),
});
mutation.mutate('a');
const title: string | undefined = mutation.data?.title;

const pages = useInfiniteQuery({
  queryKey: ['page'] as const,
  queryFn: async ({ pageParam }) => pageParam,
  initialPageParam: 0,
  getNextPageParam: (last) => last + 1,
});
const first: number | undefined = pages.data?.pages[0];

interface Item {
  readonly id: number;
}
declare const Item: {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => { readonly value: Item };
    readonly types?: { readonly input: Item; readonly output: Item };
  };
};
const items = defineContract('/items', {
  one: get('/:id', { access: 'public', response: Item, errors: { ITEM_NOT_FOUND: 404 } }),
  add: post('/', { access: 'public', body: Item, response: Item, invalidates: ['one'] }),
});
const api = createClient(items, { baseUrl: '/api' });

const item = useQuery(() => routeQuery(api.one, { params: { id: 1 } }));
const itemId: number | undefined = item.data?.id;
const isMissing = item.error?.code === 'ITEM_NOT_FOUND';
// @ts-expect-error the route does not declare this code
const isTypo = item.error?.code === 'ITEM_NOT_FUOND';
const cachedItem = new QueryClient().getQueryData(
  routeQuery(api.one, { params: { id: 1 } }).queryKey,
)?.id;
// @ts-expect-error the route has a param
routeQuery(api.one);
// @ts-expect-error the route changes data
routeQuery(api.add, { body: { id: 1 } });

const add = useMutation({ mutationFn: (newId: number) => api.add({ body: { id: newId } }) });
const addedId: number | undefined = add.data?.id;
const nothing: void = add.mutate(1);
const added: Promise<{ id: number }> = add.mutateAsync(1);

useQuery({
  // @ts-expect-error queryKey must be an array
  queryKey: 'user',
  queryFn: async () => 1,
});

void name;
void ready;
void id;
void fetched;
void count;
void skippedData;
void title;
void first;
void itemId;
void isMissing;
void isTypo;
void cachedItem;
void addedId;
void nothing;
void added;
