import {web} from "../../web.mts";

export default web.pipe((request) => Response.json(request.params));
