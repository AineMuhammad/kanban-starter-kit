"use client";

import { ErrorView } from "@/components/ui/error-view";

export default function RootError({ retry }: { retry: () => void }) {
  return <ErrorView reset={retry} />;
}
