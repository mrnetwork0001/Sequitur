import { redirect } from "next/navigation";

// The terminal used to live at /app.
export default function LegacyAppRoute() {
  redirect("/markets");
}
