import { ArrowUpRight } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { clsx } from "clsx";

type WhatsAppOrderLinkProps = {
  href: string;
  variant: "product" | "header";
  onClick?: () => void;
};

export function WhatsAppOrderLink({
  href,
  variant,
  onClick,
}: WhatsAppOrderLinkProps) {
  const compact = variant === "header";
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={onClick}
      className={clsx(
        "group relative isolate flex items-center overflow-hidden rounded-full bg-purchase bg-linear-to-r from-[#0b665d] via-[#08544e] to-[#073e3b] text-white motion-safe:transition-transform motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.98]",
        compact
          ? "min-h-11 shrink-0 gap-2 py-1.5 pr-1.5 pl-3 shadow-[inset_0_1px_0_#ffffff26,0_3px_8px_#084d461a] lg:pl-3.5"
          : "mx-auto mt-2 min-h-14 w-full max-w-[22rem] gap-2.5 py-2 pr-2 pl-4 shadow-[inset_0_1px_0_#ffffff26,0_5px_14px_#084d4626] min-[360px]:gap-3 min-[360px]:pl-5 sm:min-h-16 sm:pr-2.5 sm:pl-6",
      )}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 112 64"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-[31%]"
        fill="none"
      >
        <path
          d="M0 65C65 56 38 0 112 -6V65Z"
          fill="#36bca2"
          fillOpacity=".23"
        />
        <path
          d="M0 65C65 56 38 0 112 -6"
          stroke="#91e3c9"
          strokeOpacity=".42"
        />
        <path
          d="M17 65C79 53 50 2 112 1V65Z"
          fill="#5addb8"
          fillOpacity=".14"
        />
        <path
          d="M33 65C89 52 65 8 112 7"
          stroke="#f6dfb1"
          strokeOpacity=".68"
        />
      </svg>
      <span className="shrink-0">
        <WhatsAppIcon size={compact ? 24 : 32} />
      </span>
      <span
        className={clsx(
          "min-w-0 leading-snug font-semibold",
          compact
            ? "text-sm whitespace-nowrap lg:text-[15px]"
            : "text-base [overflow-wrap:anywhere] min-[360px]:text-lg",
        )}
      >
        {compact ? "WhatsApp-এ অর্ডার" : "WhatsApp-এ অর্ডার করুন"}
      </span>
      <span
        className={clsx(
          "grid shrink-0 place-items-center rounded-full bg-[#e1f8ed] text-[#064f47] group-hover:bg-white",
          compact ? "ml-1 size-8" : "ml-auto size-10 sm:size-11",
        )}
      >
        <ArrowUpRight
          aria-hidden="true"
          size={compact ? 18 : 22}
          className="motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
        />
      </span>
    </a>
  );
}
