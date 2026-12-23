import {site} from "../../../site.mts";

export default site.pipe((request) => Response.json(request.params));
