import type { ReactElement } from "react";
import { cx, field } from "./ui/styles";

interface InputProps {
  type: string;
  label?: string;
  name?: string;
  placeholder: string;
  value?: string;
  icons?: ReactElement;
  onChangeValue?: (value: string) => void;
}

export default function Input({ type, icons, label, name, placeholder, value, onChangeValue }: InputProps) {
  return (
    <div className="flex flex-col">
      {label && (
        <label className="w-full mb-2 text-sm font-medium text-ink-body" htmlFor={name}>
          {label}
        </label>
      )}
      <div className={cx(field, "flex items-center gap-2 px-3 py-2.5")}>
        {icons && <span className="text-ink-muted">{icons}</span>}
        <input
          type={type}
          name={name}
          id={name}
          value={value || ""}
          onChange={(e) => onChangeValue?.(e.target.value)}
          className="outline-none w-full bg-transparent text-ink placeholder:text-ink-muted"
          placeholder={placeholder}
          aria-label={label ? undefined : placeholder}
        />
      </div>
    </div>
  );
}
