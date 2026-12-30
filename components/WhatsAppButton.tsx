"use client";

import { trackWhatsAppClick } from "@/lib/trackEvent";
import { WhatsAppIcon } from "./icons/WhatsAppIcon";

interface WhatsAppButtonProps {
  phone?: string;
  message?: string;
  className?: string;
}

export function WhatsAppButton({
  phone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "",
  message = "হ্যালো! আমার সাহায্য দরকার।",
  className = "",
}: WhatsAppButtonProps) {
  const handleClick = () => {
    trackWhatsAppClick("floating_button");
    const cleanPhone = phone.replace(/[^\d+]/g, "");
    if (!cleanPhone) return;
    const encodedMessage = encodeURIComponent(message);
    window.open(
      `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedMessage}`,
      "_blank",
    );
  };

  return (
    <>
      <style>{`
        @keyframes wa-ping {
          0%   { transform: scale(1); opacity: 0.6; }
          70%  { transform: scale(1.7); opacity: 0; }
          100% { transform: scale(1.7); opacity: 0; }
        }
        @keyframes wa-bounce {
          0%, 100% { transform: translateY(0); }
          30%       { transform: translateY(-6px); }
          60%       { transform: translateY(-2px); }
        }
        .wa-ping { animation: wa-ping 2s ease-out infinite; }
        .wa-icon { animation: wa-bounce 3s ease-in-out infinite; }
        .wa-btn:hover .wa-icon { animation: none; transform: scale(1.15); }
      `}</style>

      <button
        onClick={handleClick}
        aria-label="Contact us on WhatsApp"
        className={`wa-btn fixed bottom-[calc(80px+env(safe-area-inset-bottom))] right-4 z-50 lg:bottom-6 ${className}`}
        style={{
          background: "none",
          border: "none",
          padding: 0,
          cursor: "pointer",
        }}
      >
        {/* Ping ring */}
        <span
          className="wa-ping absolute inset-0 rounded-full"
          style={{ backgroundColor: "#25D366", pointerEvents: "none" }}
        />

        {/* Main button */}
        <span
          className="relative flex h-12 w-12 items-center justify-center rounded-full shadow-xl"
          style={{
            background: "linear-gradient(135deg, #128C7E 0%, #075E54 100%)",
          }}
        >
          {/* WhatsApp SVG icon */}
          <span className="wa-icon">
            <WhatsAppIcon />
          </span>
        </span>
      </button>
    </>
  );
}
