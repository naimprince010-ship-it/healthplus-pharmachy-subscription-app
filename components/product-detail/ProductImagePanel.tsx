"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ZoomIn, X } from "lucide-react";
import { CategoryIconByKey } from "@/components/icons/CategoryIcons";
import type { CategoryIconKey } from "@/lib/category-icon-key";

export function ProductImagePanel({
  name,
  imageUrl,
  iconKey,
  padded = false,
}: {
  name: string;
  imageUrl: string | null;
  iconKey: CategoryIconKey;
  padded?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const zoomDialog = useRef<HTMLDialogElement>(null);
  const hasImage = Boolean(imageUrl && !failed);
  return (
    <>
      <div className="relative isolate h-[clamp(205px,57vw,300px)] overflow-hidden rounded-2xl bg-[linear-gradient(128deg,#e0eef6,#f8fbfd_25%,#e7f3f9_49%,#f1f8fd_64%,#dceaf6)] md:h-full md:min-h-[350px] lg:min-h-[414px]">
        {hasImage ? (
          <Image
            src={imageUrl!}
            alt={name}
            fill
            loading="eager"
            fetchPriority="high"
            sizes="(max-width:767px) 90vw, (max-width:1200px) 44vw, 550px"
            className={`object-contain mix-blend-multiply ${padded ? "-translate-x-[2%] -translate-y-[4%] scale-[1.23] md:scale-110" : "p-2"}`}
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-[#FDF2F4] text-teal-700/40">
            <CategoryIconByKey iconKey={iconKey} className="h-24 w-24" />
          </div>
        )}
        {hasImage && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => zoomDialog.current?.showModal()}
            aria-label="বড় করে দেখুন"
            className="absolute inset-0 flex cursor-zoom-in items-end justify-end p-2.5 focus-visible:-outline-offset-4"
          >
            <span className="grid size-10 place-items-center rounded-full bg-white text-store-ink shadow-sm">
              <ZoomIn className="size-5" aria-hidden />
            </span>
          </button>
        )}
      </div>
      {hasImage && (
        <dialog
          ref={zoomDialog}
          className="product-image-dialog fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none place-items-center bg-transparent p-4 open:grid backdrop:bg-black/80"
          aria-label={`${name} বড় ছবি`}
        >
          <button
            type="button"
            onClick={() => zoomDialog.current?.close()}
            className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-800"
            aria-label="বন্ধ করুন"
          >
            <X />
          </button>
          <div className="relative h-[85dvh] w-full max-w-[900px]">
            <Image
              src={imageUrl!}
              alt={name}
              fill
              sizes="(max-width: 932px) calc(100vw - 32px), 900px"
              className="object-contain"
            />
          </div>
        </dialog>
      )}
    </>
  );
}
