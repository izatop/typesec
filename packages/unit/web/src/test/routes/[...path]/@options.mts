import {web} from "../../web.mts";

export default web.pipe(() => new Response(null, {status: 204}));
