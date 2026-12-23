import {use} from "@typesec/runtime";

import {web} from "../web.mts";

/** Reports the task controller that handles the request. */
export default web.pipe(() => Response.json(use().stack));
