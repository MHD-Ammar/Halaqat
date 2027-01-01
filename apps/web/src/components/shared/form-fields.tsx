"use client";

/**
 * The form boxes every form uses, each with its label, optional hint and the
 * translated error under it, so a form is a list of fields and not the same
 * dozen lines again and again. They take the form's `control` and the field's
 * `name`, so the names are checked against the form's values.
 */

import type { ReactNode } from "react";
import type { Control, FieldPath, FieldValues } from "react-hook-form";

import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { numberBoxValue, numberFromBox } from "@/lib/number-box";

interface FieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label: ReactNode;
  /** A line under the box that says what to write */
  hint?: ReactNode;
  className?: string;
  disabled?: boolean;
}

/** One line of text (an empty value shows as an empty box) */
export function TextField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  className,
  disabled,
  placeholder,
  type = "text",
  dir,
  autoComplete,
}: FieldProps<T> & {
  placeholder?: string;
  type?: "text" | "email" | "password" | "url" | "tel" | "date";
  dir?: "ltr" | "rtl";
  autoComplete?: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type={type}
              dir={dir}
              autoComplete={autoComplete}
              placeholder={placeholder}
              disabled={disabled}
              {...field}
              value={field.value ?? ""}
            />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** A phone number (number keypad, left to right, only a number's characters) */
export function PhoneField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  className,
  disabled,
  placeholder = "+963 9xx xxx xxx",
}: FieldProps<T> & { placeholder?: string }) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <PhoneInput placeholder={placeholder} disabled={disabled} {...field} value={field.value ?? ""} />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Several lines of text */
export function TextareaField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  className,
  disabled,
  placeholder,
  rows = 3,
}: FieldProps<T> & { placeholder?: string; rows?: number }) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Textarea placeholder={placeholder} rows={rows} disabled={disabled} {...field} value={field.value ?? ""} />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * A number box: a cleared box holds `empty` (undefined, which a schema calls
 * required, or null where empty means none), and a non-number NaN, so nothing
 * is saved as 0 by mistake
 */
export function NumberField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  className,
  disabled,
  placeholder,
  empty,
  step,
}: FieldProps<T> & {
  placeholder?: string;
  empty?: null;
  /** "0.1" for a box that takes tenths (a multiplier) */
  step?: string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type="number"
              inputMode={step ? "decimal" : "numeric"}
              step={step}
              placeholder={placeholder}
              disabled={disabled}
              {...field}
              value={numberBoxValue(field.value)}
              onChange={(e) => field.onChange(numberFromBox(e.target, empty))}
            />
          </FormControl>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** A choice from a short list */
export function SelectField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  className,
  disabled,
  placeholder,
  options,
}: FieldProps<T> & { placeholder?: string; options: { value: string; label: ReactNode }[] }) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>{label}</FormLabel>
          <Select onValueChange={field.onChange} value={field.value ?? ""} disabled={disabled}>
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hint && <FormDescription>{hint}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** An on/off switch in a bordered row, the label and hint at the start */
export function SwitchField<T extends FieldValues>({ control, name, label, hint, className, disabled }: FieldProps<T>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className ?? "flex flex-row items-center justify-between rounded-lg border p-4"}>
          <div className="space-y-0.5">
            <FormLabel className="text-base">{label}</FormLabel>
            {hint && <FormDescription>{hint}</FormDescription>}
          </div>
          <FormControl>
            <Switch checked={!!field.value} onCheckedChange={field.onChange} disabled={disabled} />
          </FormControl>
        </FormItem>
      )}
    />
  );
}
