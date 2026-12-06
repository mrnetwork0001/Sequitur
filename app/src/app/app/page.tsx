"use client";

// "Open the app": phones start on Today, wide windows on Markets.
// Decided after mount, so the server never guesses the screen size.
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function OpenApp() {
  const router = useRouter();
  useEffect(() => {
    router.replace(window.matchMedia("(max-width: 900px)").matches ? "/today" : "/markets");
  }, [router]);
  return <div className="min-h-screen bg-bg" />;
}
