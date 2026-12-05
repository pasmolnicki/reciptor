import Link from "next/link";
import type { ComponentProps, HTMLAttributes, ReactNode } from "react";
import type { ButtonHTMLAttributes, InputHTMLAttributes } from "react";

type ClassNameProps = {
  className?: string;
};

const buttonVariants = {
  primary:
    "bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300",
  secondary:
    "border border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900",
  subtle:
    "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100",
  danger:
    "text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40",
} as const;

const buttonSizes = {
  sm: "rounded-md px-2.5 py-1.5 text-xs",
  md: "rounded-lg px-4 py-2.5 text-sm",
  lg: "rounded-lg px-4 py-3 text-sm",
} as const;

type ButtonVariant = keyof typeof buttonVariants;
type ButtonSize = keyof typeof buttonSizes;
type ButtonStyleProps = ClassNameProps & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
};

function buttonClassName({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
}: ButtonStyleProps) {
  return [
    "inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    buttonVariants[variant],
    buttonSizes[size],
    fullWidth ? "w-full" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  ButtonStyleProps;

export function Button({
  variant,
  size,
  fullWidth,
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={buttonClassName({ variant, size, fullWidth, className })}
    />
  );
}

export type ButtonLinkProps = Omit<
  ComponentProps<typeof Link>,
  "className"
> &
  ButtonStyleProps;

export function ButtonLink({
  variant = "secondary",
  size,
  fullWidth,
  className,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      {...props}
      className={buttonClassName({ variant, size, fullWidth, className })}
    />
  );
}

export type PageLayoutProps = ClassNameProps & {
  children: ReactNode;
  contentClassName?: string;
  size?: "narrow" | "medium" | "receipt" | "wide";
  centered?: boolean;
};

const contentWidths = {
  narrow: "max-w-md",
  medium: "max-w-xl",
  receipt: "max-w-3xl",
  wide: "max-w-4xl",
} as const;

export function PageLayout({
  children,
  className,
  contentClassName,
  size = "wide",
  centered = false,
}: PageLayoutProps) {
  return (
    <main
      className={[
        "flex flex-1 bg-zinc-50 font-sans dark:bg-black",
        centered ? "items-center justify-center" : "",
        className ?? "px-4 py-8 sm:px-6 sm:py-12",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        className={[
          "w-full",
          contentWidths[size],
          centered ? "" : "mx-auto",
          contentClassName ?? "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {children}
      </div>
    </main>
  );
}

export type CardProps = HTMLAttributes<HTMLElement> & {
  as?: "section" | "article" | "div";
  padding?: "none" | "sm" | "md" | "lg";
  shape?: "default" | "compact";
};

const cardPadding = {
  none: "",
  sm: "p-3",
  md: "p-5 sm:p-6",
  lg: "p-6",
} as const;

export function Card({
  as: Tag = "section",
  padding = "md",
  shape = "default",
  className,
  ...props
}: CardProps) {
  return (
    <Tag
      {...props}
      className={[
        shape === "compact" ? "rounded-xl" : "rounded-2xl",
        "border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950",
        cardPadding[padding],
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export type TextProps = HTMLAttributes<HTMLElement> &
  ClassNameProps & {
    as?: "p" | "span" | "h1" | "h2" | "h3" | "label";
    variant?: "body" | "muted" | "caption" | "eyebrow" | "title" | "heading";
    children?: ReactNode;
  };

const textVariants = {
  body: "text-sm text-zinc-800 dark:text-zinc-200",
  muted: "text-sm text-zinc-600 dark:text-zinc-400",
  caption: "text-xs text-zinc-500 dark:text-zinc-400",
  eyebrow: "text-sm font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400",
  title: "text-lg font-semibold text-zinc-900 dark:text-zinc-50",
  heading: "text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50",
} as const;

export function Text({
  as: Tag = "p",
  variant = "body",
  className,
  ...props
}: TextProps) {
  return (
    <Tag
      {...props}
      className={[textVariants[variant], className ?? ""]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export type AlertProps = HTMLAttributes<HTMLDivElement> & {
  variant?: "error" | "success" | "info";
  size?: "sm" | "md";
};

const alertVariants = {
  error:
    "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300",
  success:
    "border-green-200 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-300",
  info: "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300",
} as const;

export function Alert({
  variant = "info",
  size = "md",
  role,
  className,
  ...props
}: AlertProps) {
  return (
    <div
      {...props}
      role={role ?? (variant === "error" ? "alert" : "status")}
      className={[
        size === "md" ? "rounded-xl p-4 text-sm" : "rounded-lg p-3 text-xs",
        "border",
        alertVariants[variant],
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> &
  ClassNameProps & {
    size?: "sm" | "md";
  };

export function Input({
  size = "md",
  className,
  ...props
}: InputProps) {
  return (
    <input
      {...props}
      className={[
        "w-full border border-zinc-300 bg-white text-zinc-900 outline-none transition focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-500 dark:focus:ring-zinc-800",
        size === "md" ? "rounded-lg px-3 py-2.5 text-sm" : "rounded-md px-2 py-1.5 text-xs",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export type ListProps = HTMLAttributes<HTMLUListElement> & {
  divided?: boolean;
};

export function List({
  divided = true,
  className,
  ...props
}: ListProps) {
  return (
    <ul
      {...props}
      className={[
        divided ? "divide-y divide-zinc-100 dark:divide-zinc-800" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export type ListItemProps = HTMLAttributes<HTMLLIElement> & {
  spacing?: "none" | "sm" | "md";
};

export function ListItem({
  spacing = "md",
  className,
  ...props
}: ListItemProps) {
  return (
    <li
      {...props}
      className={[
        spacing === "md" ? "py-3" : spacing === "sm" ? "py-2.5" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
