// No session check here: layouts don't re-render on client navigation, so
// every account page calls requireUser() itself (see lib/session.ts).
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">{children}</div>
  );
}
