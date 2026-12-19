import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 max-w-full text-center max-sm:min-h-11 max-sm:h-auto max-sm:py-2 sm:whitespace-nowrap rounded-lg text-sm font-medium tracking-[-0.01em] transition-[color,background-color,transform,box-shadow] disabled:pointer-events-none disabled:opacity-50 active:translate-y-px [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-control hover:bg-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-control hover:bg-neutral-700",
        outline: "border border-input bg-background shadow-control hover:bg-muted",
        ghost: "hover:bg-muted",
        link: "text-accent-foreground hover:underline underline-offset-4",
      },
      size: {
        default: "h-10 px-4",
        sm: "h-9 px-3 text-[13px]",
        lg: "h-12 px-5 text-[15px] sm:h-13 sm:px-6 sm:text-base",
        icon: "size-10 max-sm:min-w-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  variant,
  size,
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
