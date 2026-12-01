// Client-importable server functions for shortlists. Logic lives in `shortlists.server.ts`.
import { createServerFn } from "@tanstack/react-start";
import { deleteShortlistInput, publicShortlistInput, saveShortlistInput } from "./schemas.ts";
import {
  deleteShortlist as deleteShortlistImpl,
  getPublicShortlist as getPublicShortlistImpl,
  listMyShortlists as listMyShortlistsImpl,
  saveShortlist as saveShortlistImpl,
} from "./shortlists.server.ts";

export const listMyShortlists = createServerFn({ method: "GET" }).handler(() =>
  listMyShortlistsImpl(),
);

export const saveShortlist = createServerFn({ method: "POST" })
  .validator(saveShortlistInput)
  .handler(({ data }) => saveShortlistImpl(data));

export const deleteShortlist = createServerFn({ method: "POST" })
  .validator(deleteShortlistInput)
  .handler(({ data }) => deleteShortlistImpl(data.id));

export const getPublicShortlist = createServerFn({ method: "GET" })
  .validator(publicShortlistInput)
  .handler(({ data }) => getPublicShortlistImpl(data.slug));
