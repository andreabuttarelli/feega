---
title: Page states
description: Show the page signed in, signed out, loading, empty or in error, and edit the texts of each state.
sidebar:
  order: 23
---

A page often shows different things depending on who looks at it and what has loaded. Page state in the more menu (three dots) next to the page address forces one of those states in the preview, so the texts of that branch are on the page and you can select and edit them. Nothing is written to your code: the state is a preview setting.

## The states

| State | What it forces |
|---|---|
| Default | Nothing. The app decides |
| Signed in | The signed-in branch |
| Signed out | The signed-out branch |
| Loading | Loading flags and fallbacks |
| Empty | A list with no items |
| Error | A failed request |
| Not found page | Opens a path that does not exist, so `not-found`, `+error.svelte`, `error.vue` or `404.astro` renders |

Choosing a state reloads the preview. The state stays while you move between pages of the app.

## What Feega can force

| Library | Forced |
|---|---|
| Clerk (`@clerk/nextjs`, `@clerk/clerk-react`, `@clerk/remix`) | `<SignedIn>`, `<SignedOut>`, `<ClerkLoading>`, `<ClerkLoaded>`, `useUser`, `useAuth` |
| Convex (`convex/react`) | `<Authenticated>`, `<Unauthenticated>`, `<AuthLoading>` |
| next-auth (`next-auth/react`) | `useSession`: `status` and `data` |
| Supabase (`@supabase/auth-helpers-react`) | `useSession`, `useUser` |
| TanStack Query (`@tanstack/react-query`) | `useQuery`: loading, empty (`data` is `[]`) and error |
| SWR (`swr`) | `useSWR`: loading, empty (`data` is `[]`) and error |

The dev plugin (`feega-source-map` for Vite, `withFeegaSource` for Next.js) wraps these imports while the dev server loads a file. Your files on disk do not change and production builds are not touched.

## Limits

- React only: `.jsx` and `.tsx` files. Svelte, Vue and Astro components are not wrapped. Use Not found page for their error pages.
- In the Next.js App Router, only files with `'use client'`. A server component runs before the browser, so Feega cannot force it.
- A loading flag, an empty list or an error you wrote yourself (`const [loading, setLoading] = useState(true)`) is not forced. Only the libraries above are.
- Empty forces `data` to `[]`. A query whose data is an object, not a list, shows its own empty case or none.
- Supabase calls made outside a hook (`supabase.auth.getSession()`) are not forced.
- Not found page needs a framework that answers unknown paths with its own page. A single-page Vite app answers every path with the app.
