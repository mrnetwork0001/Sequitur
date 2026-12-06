// An illustration slot. Renders nothing until the file exists (see lib/art.ts).
// `.art` blends the image into either theme: in dark mode a black backdrop drops
// out; in light mode the image is inverted with hues kept, and white drops out.
import { artSrc, type ArtName } from "../lib/art";
import { cx } from "./ui";

export function Art({ name, className, alt = "", priority }: { name: ArtName; className?: string; alt?: string; priority?: boolean }) {
  const src = artSrc(name);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading={priority ? "eager" : "lazy"} decoding="async" className={cx("seq-art pointer-events-none select-none", className)} />;
}

export function hasArt(name: ArtName) {
  return artSrc(name) !== null;
}
