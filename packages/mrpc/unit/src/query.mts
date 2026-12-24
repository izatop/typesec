import {Contract, type ProtocolErrorIssue} from "@mrpc/rpc";
import {assert, AssertionException, object, ValidationException} from "@typesec/the";
import z from "zod";

/**
 * Reports a request that is not a valid query for the domain.
 * The client receives the issues, so they must not contain internal data.
 *
 * @category rpc
 */
export class QueryException extends ValidationException {
    /**
     * The issues that the client receives, with paths in the query.
     *
     * @category rpc
     */
    public readonly issues: ProtocolErrorIssue[];

    public constructor(message: string, issues: ProtocolErrorIssue[] = [{message}], options?: ErrorOptions) {
        super(message, options);

        this.issues = issues;
    }
}

/**
 * Creates a schema for the encoded queries to a tree of contracts.
 * The schema rejects unknown procedures and subscriptions.
 *
 * @category rpc
 */
export function createQuerySchema(node: unknown): z.ZodType {
    if (node instanceof Contract) {
        const {input, output} = node.config;

        return "subscriptionItem" in output
            ? z.never({error: "The transport does not support subscriptions"})
            : z.tuple([input]);
    }

    assert(object.isPlain(node), new AssertionException("A domain can contain only contracts and plain objects"));

    return z.strictObject(
        Object.fromEntries(Object.entries(node).map(([key, value]) => [key, createQuerySchema(value).optional()])),
    );
}

/**
 * Reads an encoded query from the JSON body of a request and validates it.
 * The result is still encoded, because the backend decodes each input itself.
 *
 * @category rpc
 */
export async function readQuery(request: Request, schema: z.ZodType): Promise<unknown> {
    // A page of another site cannot send this content type without a CORS preflight request.
    const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    assert(type === "application/json", new QueryException("The content type must be application/json"));

    const query = await parseBody(request);
    const {error} = schema.safeParse(query);

    if (error) {
        const issues = error.issues.map(({message, path}) => ({message, path: path.join(".")}));
        throw new QueryException("Invalid query", issues, {cause: error});
    }

    return query;
}

async function parseBody(request: Request): Promise<unknown> {
    try {
        return await request.json();
    } catch (cause) {
        throw new QueryException("The body is not valid JSON", undefined, {cause});
    }
}
