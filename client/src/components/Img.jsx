import variants from '../data/imageVariants.json';

/**
 * An <img> that offers small WebP copies of the website's own photos
 * (made by scripts/optimize-images.py). Other images, such as uploads, load as they are.
 *
 * Phones have very dense screens, so "sizes" asks for a little less than the full
 * width there: the photo looks the same and downloads much faster.
 */
export default function Img({
  src,
  sizes = '(max-width: 768px) 60vw, 400px',
  priority = false,
  ...props
}) {
  const widths = variants[src];
  const base = widths && src.replace('/assets/', '/assets/optimized/').replace(/\.\w+$/, '');
  return (
    <img
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      referrerPolicy="no-referrer"
      sizes={widths ? sizes : undefined}
      srcSet={widths?.map((width) => `${base}-${width}.webp ${width}w`).join(', ')}
      src={src}
      {...props}
    />
  );
}
