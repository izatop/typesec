import {NotFoundException} from "@typesec/the";

import {web} from "../../web.mts";

class UserNotFoundException extends NotFoundException {}

export default web.pipe((): Response => {
    throw new UserNotFoundException("No such user");
});
