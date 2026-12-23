import {schema} from "@typesec/pipe";
import z from "zod";

import {web} from "../../web.mts";

export default web
    .pipe((request) => Object.fromEntries(new URL(request.url).searchParams))
    .pipe(schema(z.object({page: z.string()})))
    .pipe(({page}) => new Response(page));
