import {web} from "../../web.mts";

export default web.pipe((): Response => {
    throw new Error("Secret reason");
});
