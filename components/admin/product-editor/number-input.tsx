"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

type Props = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: number;
  onValueChange: (value: number) => void;
  /** Rupee mode: shows ₹ with up to 2 decimals while `value` is in paise. */
  rupees?: boolean;
};

const toText = (value: number, rupees: boolean) =>
  rupees ? String(value / 100) : String(value);

/**
 * Number box that lets the user type freely ("12.", "" while retyping) and
 * only reports whole, valid numbers. Reverts to the last valid value on blur.
 */
export function NumberInput({ value, onValueChange, rupees = false, onBlur, ...props }: Props) {
  const [text, setText] = useState(() => toText(value, rupees));
  const [shown, setShown] = useState(value);

  // The value was changed from outside (e.g. "apply to all rows").
  if (value !== shown) {
    setShown(value);
    setText(toText(value, rupees));
  }

  return (
    <Input
      {...props}
      type="text"
      inputMode={rupees ? "decimal" : "numeric"}
      value={text}
      onChange={(event) => {
        const next = event.target.value.replace(rupees ? /[^\d.]/g : /\D/g, "");
        setText(next);
        if (next === "" || next === ".") return;
        const number = Number(next);
        if (!Number.isFinite(number)) return;
        const parsed = rupees ? Math.round(number * 100) : Math.trunc(number);
        setShown(parsed);
        onValueChange(parsed);
      }}
      onBlur={(event) => {
        setText(toText(value, rupees));
        onBlur?.(event);
      }}
    />
  );
}
