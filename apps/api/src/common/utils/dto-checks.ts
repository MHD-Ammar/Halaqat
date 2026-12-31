import { ValidateBy, type ValidationOptions } from "class-validator";

/**
 * Text of at most `max` characters (code points). Unlike MaxLength, a value that isn't text
 * passes here, so a missing value gets only its own message (IsString's), not
 * also a length one.
 */
export function TextUpTo(max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    // (counted in code points, so most emoji count once, without the spaces
    // around the text, which is saved trimmed; the app's forms count the same way)
    { name: "textUpTo", constraints: [max], validator: { validate: (value: unknown) => typeof value !== "string" || [...value.trim()].length <= max } },
    options,
  );
}

/**
 * Text of at least `min` characters, counted as TextUpTo counts them and
 * without the spaces around it (anything else is left to IsString)
 */
export function TextAtLeast(min: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    { name: "textAtLeast", constraints: [min], validator: { validate: (value: unknown) => typeof value !== "string" || [...value.trim()].length >= min } },
    options,
  );
}

/**
 * Text when a value is given: a missing value (undefined or null) passes here,
 * so it gets only IsDefined's message, and a value of another kind gets this one.
 */
export function IsTextWhenGiven(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    { name: "isTextWhenGiven", validator: { validate: (value: unknown) => value === undefined || value === null || typeof value === "string" } },
    options,
  );
}
