import {schema} from "@typesec/pipe";
import z from "zod";

import {web} from "../../web.mts";

export default web
    .pipe((request) => request.params)
    .pipe(schema(z.object({id: z.string()})))
    .pipe(({id}) => Response.json({id}));
