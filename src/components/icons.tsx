// Small shared icon set — consistent 1.5-2px stroke weight, used in place of emoji
// glyphs across the app so every control reads as one refined system.

function base() {
  return { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;
}

export function PaperclipIcon() {
  return (
    <svg {...base()}>
      <path d="M21 11.5 12.5 20a4 4 0 0 1-5.66-5.66L15 6.17a2.5 2.5 0 0 1 3.54 3.54L10 18.24a1 1 0 0 1-1.41-1.41L16.5 9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function XIcon() {
  return (
    <svg {...base()}>
      <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}

export function PencilIcon() {
  return (
    <svg {...base()}>
      <path d="M12 20h9" strokeLinecap="round" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg {...base()}>
      <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
