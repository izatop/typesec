import {ApplicationException} from "@typesec/the";

import {web} from "../../web.mts";

/** The meta of the test unit sets the status code of this class. */
class PaymentRequiredException extends ApplicationException {}

export default web.pipe(async (): Promise<Response> => {
    throw new PaymentRequiredException("Secret reason");
});
