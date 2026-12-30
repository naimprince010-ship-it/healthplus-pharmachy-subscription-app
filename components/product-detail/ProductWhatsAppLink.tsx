import { ArrowUpRight } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";

export function ProductWhatsAppLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="group relative isolate mx-auto mt-2 flex min-h-14 w-full max-w-[22rem] items-center gap-2.5 overflow-hidden rounded-full bg-purchase bg-linear-to-r from-[#0b665d] via-[#08544e] to-[#073e3b] py-2 pr-2 pl-4 text-white shadow-[inset_0_1px_0_#ffffff26,0_5px_14px_#084d4626] motion-safe:transition-transform motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.98] min-[360px]:gap-3 min-[360px]:pl-5 sm:min-h-16 sm:pr-2.5 sm:pl-6"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 112 64"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-[31%]"
        fill="none"
      >
        <path d="M0 65C65 56 38 0 112 -6V65Z" fill="#36bca2" fillOpacity=".23" />
        <path d="M0 65C65 56 38 0 112 -6" stroke="#91e3c9" strokeOpacity=".42" />
        <path d="M17 65C79 53 50 2 112 1V65Z" fill="#5addb8" fillOpacity=".14" />
        <path d="M33 65C89 52 65 8 112 7" stroke="#f6dfb1" strokeOpacity=".68" />
      </svg>
      <span className="shrink-0">
        <WhatsAppIcon size={32} />
      </span>
      <span className="min-w-0 text-base leading-snug font-semibold [overflow-wrap:anywhere] min-[360px]:text-lg">
        WhatsApp-এ অর্ডার করুন
      </span>
      <span className="ml-auto grid size-10 shrink-0 place-items-center rounded-full bg-[#e1f8ed] text-[#064f47] group-hover:bg-white sm:size-11">
        <ArrowUpRight
          aria-hidden="true"
          className="size-[22px] motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5"
        />
      </span>
    </a>
  );
}
