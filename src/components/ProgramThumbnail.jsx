import { useState } from 'react';
import '../styles/program-thumbnail.css';

/** Keep the artwork intact, trimming only matching blank margins. */
export default function ProgramThumbnail({ src }) {
  const [image, setImage] = useState(null);
  const [uncors, setUncors] = useState(null);
  const crop = image && image.src === src ? image.crop : null;
  // The storage API only permits production origins for canvas-readable images.
  // Use Vite's existing same-origin proxy locally rather than silently losing trimming.
  const imageSrc =
    import.meta.env.DEV &&
    src?.startsWith('https://storage.clovercode.org/api/v2/images/')
      ? src.replace('https://storage.clovercode.org', '/__project-storage')
      : src;
  const crossOrigin = uncors === src ? undefined : 'anonymous';

  function inspect(event) {
    const img = event.currentTarget;
    let bounds = null;
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(
        1,
        512 / Math.max(img.naturalWidth, img.naturalHeight),
      );
      canvas.width = Math.max(1, Math.round(scale * img.naturalWidth));
      canvas.height = Math.max(1, Math.round(scale * img.naturalHeight));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const blank = (x, y, white) => {
        const i = (y * canvas.width + x) * 4;
        return (
          data[i + 3] < 10 ||
          (white
            ? data[i] > 246 && data[i + 1] > 246 && data[i + 2] > 246
            : data[i] < 9 && data[i + 1] < 9 && data[i + 2] < 9)
        );
      };
      const edge = (length, across, pixel) => {
        const white = blank(...pixel(0, 0), true);
        let count = 0;
        const limit = Math.floor(length * 0.24);
        while (
          count < limit &&
          Array.from({ length: across }, (_, n) => pixel(count, n)).every(
            ([x, y]) => blank(x, y, white),
          )
        )
          count++;
        // Ignore tiny outlines and mostly blank artwork rather than treating them as letterboxing.
        // Clear the one-pixel compression/interpolation fringe at a detected matte edge.
        return count < limit && count >= Math.max(2, length * 0.03)
          ? count + 1
          : 0;
      };
      const w = canvas.width,
        h = canvas.height;
      let top = edge(h, w, (n, x) => [x, n]);
      let bottom = edge(h, w, (n, x) => [x, h - n - 1]);
      let left = edge(w, h, (n, y) => [n, y]);
      let right = edge(w, h, (n, y) => [w - n - 1, y]);
      // Only trim matching pairs of margins; a one-sided blank edge is likely artwork.
      const matched = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= 2;
      if (!matched(top, bottom)) top = bottom = 0;
      if (!matched(left, right)) left = right = 0;
      if (top || left)
        bounds = {
          ratio:
            (img.naturalWidth * (w - left - right)) /
            w /
            ((img.naturalHeight * (h - top - bottom)) / h),
          width: `${(100 * w) / (w - left - right)}%`,
          height: `${(100 * h) / (h - top - bottom)}%`,
          left: `${(-100 * left) / (w - left - right)}%`,
          top: `${(-100 * top) / (h - top - bottom)}%`,
        };
    } catch {
      // Cross-origin images without canvas permission still get the normal contain layout.
    }
    setImage({ src, crop: bounds });
  }

  if (!src) return <span className="program-thumbnail" aria-hidden="true" />;
  return (
    <span className="program-thumbnail" aria-hidden="true">
      <span className="program-thumbnail-backdrop">
        <img
          src={imageSrc}
          alt=""
          loading="lazy"
          decoding="async"
          style={
            crop
              ? {
                  position: 'absolute',
                  objectFit: 'fill',
                  width: crop.width,
                  height: crop.height,
                  left: crop.left,
                  top: crop.top,
                }
              : undefined
          }
        />
      </span>
      <span
        className="program-thumbnail-art"
        style={
          crop
            ? {
                width: `min(100%, ${100 * crop.ratio}cqh)`,
                height: `min(100%, ${100 / crop.ratio}cqw)`,
                aspectRatio: crop.ratio,
                // Keep subpixel resampling of the old matte from bleeding along the join.
                clipPath: 'inset(0.75px)',
              }
            : undefined
        }
      >
        <img
          className={`program-thumbnail-image${crop ? ' is-trimmed' : ''}`}
          src={imageSrc}
          alt=""
          loading="lazy"
          decoding="async"
          crossOrigin={crossOrigin}
          onLoad={inspect}
          onError={() => {
            if (uncors !== src) setUncors(src);
          }}
          style={
            crop
              ? {
                  width: crop.width,
                  height: crop.height,
                  left: crop.left,
                  top: crop.top,
                }
              : undefined
          }
        />
      </span>
    </span>
  );
}
