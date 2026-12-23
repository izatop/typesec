import {type Pipeline, pipeline} from "@typesec/pipe";
import type {Promisify} from "@typesec/the";
import {UnitAbstract} from "@typesec/unit";

/**
 * The description of a web unit.
 *
 * @category unit
 */
export type WebUnitMeta = {
    port: number;
};

/**
 * Describes a web unit and creates pipelines for its requests.
 *
 * @category unit
 * @example unit(WebUnit, {port: 3000})
 */
export class WebUnit extends UnitAbstract<WebUnitMeta> {
    /**
     * Starts a pipeline that accepts a request.
     * Without further steps, the pipeline returns the request itself, although its output type is `Response`.
     *
     * @category unit
     */
    public pipe(): Pipeline<Request, Promisify<Response>> {
        return pipeline<Request, Response>();
    }
}
