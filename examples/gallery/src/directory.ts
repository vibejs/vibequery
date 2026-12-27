import { createClient, defineContract, get, patch } from '@usevibejs/contract';
import * as v from 'valibot';

const Profile = v.object({ id: v.string(), name: v.string(), role: v.string() });

export const directory = defineContract('/directory', {
  one: get('/:id', {
    access: 'public',
    response: Profile,
    errors: { PERSON_NOT_FOUND: 404 },
  }),
  rename: patch('/:id', {
    access: 'public',
    body: v.object({ name: v.string() }),
    response: Profile,
    errors: { NAME_EMPTY: 422 },
    invalidates: ['one'],
  }),
});

const profiles: Record<string, { id: string; name: string; role: string }> = {
  ada: { id: 'ada', name: 'Ada Lovelace', role: 'Mathematician' },
};

function problem(status: number, code: string, title: string): Response {
  return Response.json(
    { type: 'about:blank', title, status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
}

/** The API client of the example. Its `fetch` answers in the browser, in place of a server. */
export const directoryApi = createClient(directory, {
  baseUrl: 'https://directory.test',
  fetch: async (request) => {
    const id = new URL(request.url).pathname.split('/').at(-1) ?? '';
    const profile = profiles[id];
    if (!profile) return problem(404, 'PERSON_NOT_FOUND', 'Not found');
    if (request.method === 'PATCH') {
      const { name } = (await request.json()) as { name: string };
      if (name === '') return problem(422, 'NAME_EMPTY', 'Enter a name');
      profile.name = name;
    }
    return Response.json(profile);
  },
});
