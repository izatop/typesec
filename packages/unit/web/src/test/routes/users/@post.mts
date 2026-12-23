import {web} from "../../web.mts";

export default web.pipe(() => new Response("created", {status: 201}));
