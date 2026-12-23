import {PathIndexer} from "./PathIndexer.mts";

/**
 * Creates an indexer for the directory of the current module.
 *
 * @category indexer
 * @example export default index(import.meta)
 */
export function index(meta: ImportMeta): PathIndexer {
    return new PathIndexer(meta);
}
