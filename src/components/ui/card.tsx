import type { ComponentProps } from "react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// shadcn/ui Card adapted to the public Review pages.
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={twMerge(clsx("flex flex-col gap-5 rounded-2xl border border-solid border-stone-200 bg-white p-7 shadow-sm", className))} {...props} />;
}
