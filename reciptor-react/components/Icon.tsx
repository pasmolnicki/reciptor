import type { ReactNode, SVGProps } from "react";

export type IconName = "upload" | "edit" | "close" | "arrow-up" | "arrow-down";

export type IconProps = SVGProps<SVGSVGElement> & {
  name: IconName;
  size?: number;
};

const iconPaths: Record<IconName, ReactNode> = {
  upload: (
    <>
      <path d="M10 14V3m0 0L6 7m4-4 4 4" />
      <path d="M4 13v5h12v-5" />
    </>
  ),
  edit: (
    <path d="m13.5 3.5 3 3M4 16l3.5-.7L16.3 6.5a1.4 1.4 0 0 0-2-2L5.5 13.3 4 16Z" />
  ),
  close: <path d="m5 5 10 10M15 5 5 15" />,
  "arrow-up": <path d="m4 12 6-6 6 6M10 6v12" />,
  "arrow-down": <path d="m4 12 6 6 6-6M10 18V6" />,
};

export function Icon({
  name,
  size = 20,
  viewBox = "0 0 20 20",
  className,
  "aria-hidden": ariaHidden = true,
  ...props
}: IconProps) {
  return (
    <svg
      {...props}
      aria-hidden={ariaHidden}
      viewBox={viewBox}
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
      className={className}
    >
      {iconPaths[name]}
    </svg>
  );
}
