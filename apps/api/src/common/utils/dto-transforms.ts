/**
 * Transforms for request bodies (class-transformer's @Transform), so a value
 * reaches the DTO's checks in the form the column holds.
 */

/** A number sent as JSON (300) is the text the column holds ("300") */
export const numberAsText = ({ value }: { value: unknown }) => (typeof value === "number" ? String(value) : value);

/** Text without the spaces around it, so a name of spaces only counts as empty */
export const trimmedText = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
