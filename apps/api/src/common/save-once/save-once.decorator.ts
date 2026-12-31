import { SetMetadata } from "@nestjs/common";

export const SAVE_ONCE = "saveOnce";

/**
 * Marks a save route whose saves a save key makes once (see SaveOnceInterceptor).
 * Only for answers fit to keep for a day: never one that holds a secret, such
 * as a parents' link code, and never a route that sends its own response.
 * The route makes its save in one write or one transaction, so a database
 * failure undoes all of it.
 */
export const SaveOnce = () => SetMetadata(SAVE_ONCE, true);
