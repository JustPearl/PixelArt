interface P {
  className?: string;
}

const base = (className?: string) => ({
  className,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

export const IconBack = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
export const IconBrush = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 20c3 0 4-1 5-3l9-11 2 2-11 9c-2 1-3 2-3 3z" />
    <path d="M4 20c0-2 1-3 2-3" />
  </svg>
);
export const IconEraser = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M7 20L3.5 16.5a2 2 0 010-2.8l8.2-8.2a2 2 0 012.8 0l4 4a2 2 0 010 2.8L13 18a2 2 0 01-1.4.6H7z" />
    <path d="M7 20h13" />
    <path d="M8.5 8.5l6 6" />
  </svg>
);
export const IconUndo = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M8 5L4 9l4 4" />
    <path d="M4 9h10a6 6 0 010 12h-3" />
  </svg>
);
export const IconSparkle = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    <path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" strokeWidth={1.6} />
  </svg>
);
export const IconEye = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
    <circle cx="12" cy="12" r="2.6" />
  </svg>
);
export const IconGrid = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="4" y="4" width="16" height="16" />
    <path d="M4 10h16M4 16h16M10 4v16M16 4v16" strokeWidth={1.6} />
  </svg>
);
export const IconSound = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 9v6h4l5 4V5L8 9z" />
    <path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />
  </svg>
);
export const IconMute = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 9v6h4l5 4V5L8 9z" />
    <path d="M17 9l5 6M22 9l-5 6" />
  </svg>
);
export const IconPlus = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const IconMinus = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M5 12h14" />
  </svg>
);
export const IconFit = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
);
export const IconMove = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 2v20M2 12h20" />
    <path d="M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" strokeWidth={1.8} />
  </svg>
);
export const IconUpload = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v3a1.5 1.5 0 001.5 1.5h13A1.5 1.5 0 0020 19v-3" />
  </svg>
);
export const IconImage = ({ className }: P) => (
  <svg {...base(className)}>
    <rect x="3" y="4" width="18" height="16" />
    <circle cx="9" cy="10" r="1.8" />
    <path d="M3 17l5-4 4 3 4-4 5 5" />
  </svg>
);
export const IconCheck = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 12.5l5 5L20 6.5" />
  </svg>
);
export const IconDownload = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M12 4v12M7 11l5 5 5-5" />
    <path d="M4 17v2a1.5 1.5 0 001.5 1.5h13A1.5 1.5 0 0020 19v-2" />
  </svg>
);
export const IconReplay = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M3 12a9 9 0 109-9" />
    <path d="M3 4v5h5" />
  </svg>
);
export const IconX = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M5 5l14 14M19 5L5 19" />
  </svg>
);
export const IconTrash = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" />
  </svg>
);
export const IconPlay = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M7 4.5l12 7.5-12 7.5z" />
  </svg>
);
export const IconWand = ({ className }: P) => (
  <svg {...base(className)}>
    <path d="M5 19L16 8" />
    <path d="M15 4l.9 2.1L18 7l-2.1.9L15 10l-.9-2.1L12 7l2.1-.9z" strokeWidth={1.6} />
    <path d="M20 12l.6 1.4L22 14l-1.4.6L20 16l-.6-1.4L18 14l1.4-.6z" strokeWidth={1.6} />
  </svg>
);
