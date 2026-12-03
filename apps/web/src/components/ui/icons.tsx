import type { ReactNode } from "react";

function Icon({
  className,
  children,
  filled = false,
}: {
  className?: string;
  children: ReactNode;
  filled?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      viewBox="0 0 24 24"
    >
      {children}
    </svg>
  );
}

type P = { className?: string };

function icon(body: ReactNode) {
  function IconComponent({ className }: P) {
    return <Icon className={className}>{body}</Icon>;
  }
  return IconComponent;
}

export const CheckIcon = icon(<path d="M20 6 9 17l-5-5" />);

export const ClockIcon = icon(
  <>
    <circle cy="12" cx="12" r="10" />
    <path d="M12 6v6l4 2" />
  </>,
);

export const AlertCircleIcon = icon(
  <>
    <circle cy="12" cx="12" r="10" />
    <path d="M12 8v4M12 16h.01" />
  </>,
);

export const AlertTriangleIcon = icon(
  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01" />,
);

export const LoaderIcon = icon(<path d="M21 12a9 9 0 1 1-6.219-8.56" />);

export const WifiOffIcon = icon(
  <path d="M12 20h.01M8.5 16.43a5 5 0 0 1 7 0M5 12.86a10 10 0 0 1 5.17-2.69M19 12.86a10 10 0 0 0-2-1.52M2 8.82a15 15 0 0 1 4.18-2.64M22 8.82a15 15 0 0 0-11.29-3.76M2 2l20 20" />,
);

export const SendIcon = icon(<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" />);

export const ArrowLeftIcon = icon(<path d="m12 19-7-7 7-7M19 12H5" />);

export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);

export const LogOutIcon = icon(
  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
);

export function StarIcon({ className, filled = false }: P & { filled?: boolean }) {
  return (
    <Icon className={className} filled={filled}>
      <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3-6.2 3.3L8 14.2 3 9.3l6.9-1z" />
    </Icon>
  );
}
