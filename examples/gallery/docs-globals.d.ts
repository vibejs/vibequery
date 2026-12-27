// The names that the examples of the docs use without a declaration.
import type * as query from '@usevibejs/query';
import type { InjectionKey, Ref } from '@usevibejs/ui';
import type { directoryApi } from './src/directory.ts';

declare global {
  interface User {
    readonly id: string;
    readonly name: string;
  }
  interface Todo {
    readonly id: number;
    readonly title: string;
    readonly done: boolean;
  }
  interface Page {
    readonly items: readonly string[];
    readonly next: number;
    readonly previous: number;
  }

  const infiniteQueryOptions: typeof query.infiniteQueryOptions;
  const optimisticMutation: typeof query.optimisticMutation;
  const queryOptions: typeof query.queryOptions;
  const useInfiniteQuery: typeof query.useInfiniteQuery;
  const useMutation: typeof query.useMutation;
  const useQuery: typeof query.useQuery;

  interface Api {
    readonly directory: typeof directoryApi;
  }
  const API: InjectionKey<Api>;
  const api: Api;
  const client: query.QueryClient;
  const filter: Ref<string>;
  const id: Ref<string>;
  const personId: Ref<string>;
  const person: { readonly data: User | undefined };
  const next: User;

  function createApi(fetch?: typeof globalThis.fetch, baseUrl?: string): Api;
  function createTodo(title: string): Promise<Todo>;
  function fetchPage(page: number, signal: AbortSignal): Promise<Page>;
  function fetchProjects(personId: string, signal: AbortSignal): Promise<readonly string[]>;
  function fetchUser(id: string, signal: AbortSignal): Promise<User>;
  function showToast(message: string): void;
  function updateUser(input: { name: string }): Promise<User>;
}
