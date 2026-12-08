import { createElement } from "react";
import type { IconNode } from "./icons.ts";

type IconProps = { icon: IconNode; size?: number; className?: string };

/** Decorative only. The button or link around it carries the label. */
export function Icon({ icon, size = 22, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" className={className}>
      {icon.map(([tag, attrs]) => createElement(tag, attrs))}
    </svg>
  );
}
