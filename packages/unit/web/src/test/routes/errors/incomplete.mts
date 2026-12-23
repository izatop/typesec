import {web} from "../../web.mts";

/** The last step does not return a `Response`. */
export default web.pipe((request) => request.url);
