"use client";

// WhatsApp icon button, bottom-left of every page. Tapping it opens the
// shop's WhatsApp chat with a prefilled message.
// Bottom-left on purpose: the assistant chat button sits bottom-right.
// To change the number, edit WHATSAPP_NUMBER (digits only, with country
// code, no "+" or spaces).
const WHATSAPP_NUMBER = "923120921388";
const PREFILLED_MESSAGE = "Hello SCENTSABAD, I have a question about your perfumes.";

export function WhatsAppButton() {
  const href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    PREFILLED_MESSAGE,
  )}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      title="Chat on WhatsApp"
      className="fixed bottom-5 left-5 z-50 flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105"
      style={{ backgroundColor: "#25D366" }}
    >
      <svg viewBox="0 0 48 48" className="h-7 w-7" aria-hidden="true">
        <path
          fill="#fff"
          d="M24 8a15 15 0 0 0-13 22.4L8.5 39.5l9.3-2.4A15 15 0 1 0 24 8z"
        />
        <path
          d="M18.5 17.5 Q 20 27 29 29"
          fill="none"
          stroke="#25D366"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="18.5" cy="17.5" r="2.4" fill="#25D366" />
        <circle cx="29" cy="29" r="2.4" fill="#25D366" />
      </svg>
    </a>
  );
}
