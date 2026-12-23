import {web} from "../../web.mts";

export default web.pipe(() => new Response("Contact: mailto:security@example.com"));
