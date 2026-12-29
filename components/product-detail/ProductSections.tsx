"use client";

import { useId, useState, type ReactNode } from "react";

// The server supplies only sections backed by product data. Keep their full
// content in the document even when the customer switches sections.
export function ProductSections({
  sections,
}: {
  sections: { label: string; content: ReactNode }[];
}) {
  const [current, setCurrent] = useState(0);
  const prefix = useId();
  const selected = current < sections.length ? current : 0;
  return (
    <section className="mt-4 md:mt-7" aria-label="পণ্যের বিস্তারিত">
      <div
        role="group"
        aria-label="পণ্যের বিস্তারিত বিভাগ"
        className="flex flex-wrap gap-x-4 border-b border-store-line sm:gap-x-8"
      >
        {sections.map(({ label }, index) => (
          <button
            key={label}
            type="button"
            onClick={() => setCurrent(index)}
            aria-pressed={selected === index}
            aria-controls={prefix + index}
            className="min-h-11 border-b-2 border-transparent text-sm font-semibold text-[#425c60] hover:text-purchase aria-pressed:border-purchase aria-pressed:text-purchase sm:text-base"
          >
            {label}
          </button>
        ))}
      </div>
      {sections.map(({ label, content }, index) => (
        <div
          key={label}
          id={prefix + index}
          hidden={selected !== index}
          className="py-4 text-[15px] leading-relaxed text-[#425c60] [overflow-wrap:anywhere] sm:py-6 sm:text-base"
        >
          {content}
        </div>
      ))}
    </section>
  );
}
