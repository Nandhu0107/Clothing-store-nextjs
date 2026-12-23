import Link from "next/link";
import { STORE_NAME } from "@/lib/config";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-muted/40 px-4 py-12">
      <Link href="/" className="text-xl font-semibold tracking-tight">
        {STORE_NAME}
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
