"use client";

import { forwardRef, type Ref } from "react";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAvatarFrames } from "@/hooks/use-avatar-frames";

interface RewardValueInputProps {
  /** A frame is picked from the app's frames by name; anything else is typed */
  isFrame: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  framePlaceholder?: string;
  onBlur?: () => void;
  name?: string;
  /** What the form gives its field (FormControl): the label's target and the error's link */
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

/** What a gift or store item gives: a frame from a list, or extra XP or a title typed in */
export const RewardValueInput = forwardRef<HTMLElement, RewardValueInputProps>(function RewardValueInput(
  { isFrame, value, onChange, onBlur, name: fieldName, placeholder, framePlaceholder, ...field },
  ref,
) {
  const { frames, name } = useAvatarFrames();
  if (isFrame) {
    const current = value.trim();
    // A value set up before the rule (not one of the app's frames) shows as it
    // is, so the admin sees what needs fixing
    const old = current !== "" && !frames.includes(current as (typeof frames)[number]);
    return (
      <Select value={current} onValueChange={onChange} name={fieldName}>
        <SelectTrigger ref={ref as Ref<HTMLButtonElement>} onBlur={onBlur} {...field}>
          <SelectValue placeholder={framePlaceholder} />
        </SelectTrigger>
        <SelectContent>
          {old && (
            <SelectItem value={current} disabled>
              <span dir="ltr">{current}</span>
            </SelectItem>
          )}
          {frames.map((frame) => (
            <SelectItem key={frame} value={frame}>
              {name(frame)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  return (
    <Input
      ref={ref as Ref<HTMLInputElement>}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      name={fieldName}
      {...field}
    />
  );
});
