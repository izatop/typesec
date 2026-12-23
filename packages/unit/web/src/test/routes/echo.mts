import {web} from "../web.mts";

export default web
    .pipe(async (request) => ({method: request.method, body: await request.text()}))
    .pipe((received) => Response.json(received, {status: 201}));
