/**
 * A phone number box: the phone's number keypad, left to right (so "+963…"
 * keeps its plus in front), and only the characters a number holds.
 */

import * as React from "react";

import { Input } from "@/components/ui/input";
import { phoneCharacters } from "@/lib/phone";

export const PhoneInput = React.forwardRef<HTMLInputElement, Omit<React.ComponentProps<"input">, "type">>(
  ({ onChange, ...props }, ref) => (
    <Input
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      dir="ltr"
      {...props}
      onChange={(event) => {
        event.target.value = phoneCharacters(event.target.value);
        onChange?.(event);
      }}
    />
  ),
);
PhoneInput.displayName = "PhoneInput";
