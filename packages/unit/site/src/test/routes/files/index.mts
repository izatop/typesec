import {site} from "../../site.mts";

export default site.pipe(() => new Response("files"));
