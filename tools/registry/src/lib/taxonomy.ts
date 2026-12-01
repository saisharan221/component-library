import {
  type ClassifiedType,
  classifyRole,
  classifyType,
  type ItemRole,
  TYPES,
  typeLabel,
} from "@cc/core";

export { classifyRole, classifyType, type ItemRole, TYPES };
export type ComponentType = ClassifiedType;

export const TYPE_LABELS: Record<ComponentType, string> = Object.fromEntries(
  [...TYPES, "other" as const].map((t) => [t, typeLabel(t)]),
) as Record<ComponentType, string>;
