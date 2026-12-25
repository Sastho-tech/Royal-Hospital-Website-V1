import { Buffer } from 'node:buffer';

export const ALLOWED_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const ALLOWED_ORIENTATIONS = ['landscape', 'wide', 'portrait', 'square', 'poster'];
export const ALLOWED_GALLERY_CATEGORIES = [
  'Hospital & Facilities',
  'Diagnostics & Lab',
  'Patient Care',
  'New Doctor Posters',
];
export const ALLOWED_BLOG_CATEGORIES = [
  'New Doctor Joining',
  'Hospital News',
  'Announcements',
  'Health Articles',
];

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export function slugify(input = '') {
  return String(input)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || `item-${Date.now()}`;
}

/**
 * Strictly validates image URLs to prevent XSS (javascript:, data:) or path traversal.
 * Allows local /assets/... or /uploads/... paths and explicit https:// URLs.
 */
export function sanitizeImageUrl(url, fallback = '') {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  if (trimmed.includes('..') || trimmed.includes('\\')) return fallback;

  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/uploads/')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

/**
 * Validates a base64 image data URL against strict MIME allowlist, size limit, and file magic bytes.
 * Explicitly disallows SVG to avoid stored script execution.
 */
export function validateUploadedImageBase64(dataUrl) {
  if (typeof dataUrl !== 'string') {
    throw new Error('Image payload must be a base64 data URL.');
  }

  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Only PNG, JPEG, and WEBP images are supported.');
  }

  const mime = match[1];
  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');

  if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Image size must be between 1 byte and 5 MB.');
  }

  if (mime === 'image/png') {
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    if (!isPng) throw new Error('Invalid PNG file signature.');
    return { buffer, ext: '.png', mime };
  }

  if (mime === 'image/jpeg') {
    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    if (!isJpeg) throw new Error('Invalid JPEG file signature.');
    return { buffer, ext: '.jpg', mime };
  }

  if (mime === 'image/webp') {
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isWebp) throw new Error('Invalid WEBP file signature.');
    return { buffer, ext: '.webp', mime };
  }

  throw new Error('Unsupported image format.');
}

/**
 * Computes publication lifecycle, expiry date, remaining days, and public visibility.
 * publishDurationDays === 0 means evergreen (never expires).
 */
export function computePostLifecycle(post, nowInput = new Date()) {
  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const status = post.status || 'published';
  const publishedAtDate = post.publishedAt ? new Date(post.publishedAt) : new Date(now);
  const validPubDate = Number.isNaN(publishedAtDate.getTime()) ? now : publishedAtDate;
  const durationDays = Number.isFinite(Number(post.publishDurationDays))
    ? Math.max(0, Math.floor(Number(post.publishDurationDays)))
    : 0;

  if (status === 'draft') {
    return {
      isVisibleOnPublicFeed: false,
      lifecycleState: 'draft',
      expiresAt: null,
      daysRemaining: null,
    };
  }

  if (validPubDate.getTime() > now.getTime()) {
    return {
      isVisibleOnPublicFeed: false,
      lifecycleState: 'scheduled',
      expiresAt:
        durationDays > 0
          ? new Date(validPubDate.getTime() + durationDays * 86400000).toISOString()
          : null,
      daysRemaining: durationDays > 0 ? durationDays : null,
    };
  }

  if (durationDays === 0) {
    return {
      isVisibleOnPublicFeed: true,
      lifecycleState: 'evergreen',
      expiresAt: null,
      daysRemaining: null,
    };
  }

  const expiresAtMs = validPubDate.getTime() + durationDays * 86400000;
  const diffMs = expiresAtMs - now.getTime();
  const expired = diffMs <= 0;

  return {
    isVisibleOnPublicFeed: !expired,
    lifecycleState: expired ? 'expired' : 'live',
    expiresAt: new Date(expiresAtMs).toISOString(),
    daysRemaining: expired ? 0 : Math.ceil(diffMs / 86400000),
  };
}

export function filterAndSortBlogPosts(
  posts = [],
  { category = '', search = '', includeExpired = false, includeDrafts = false, now = new Date() } = {}
) {
  const enriched = posts.map((post) => {
    const lifecycle = computePostLifecycle(post, now);
    return { ...post, ...lifecycle };
  });

  let filtered = enriched.filter((post) => {
    if (!includeDrafts && post.lifecycleState === 'draft') return false;
    if (!includeDrafts && post.lifecycleState === 'scheduled') return false;
    if (!includeExpired && post.lifecycleState === 'expired') return false;
    return true;
  });

  if (category && category !== 'All' && category !== 'All Updates') {
    const target = category.trim().toLowerCase();
    filtered = filtered.filter((p) => (p.category || '').toLowerCase() === target);
  }

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(
      (p) =>
        (p.title || '').toLowerCase().includes(q) ||
        (p.excerpt || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.author || '').toLowerCase().includes(q)
    );
  }

  return filtered.sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    const orderA = Number.isFinite(Number(a.displayOrder)) ? Number(a.displayOrder) : 999;
    const orderB = Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 999;
    if (orderA !== orderB) return orderA - orderB;
    return new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime();
  });
}

export function sortGalleryItems(items = [], { category = '', includeHidden = false } = {}) {
  let list = [...items];
  if (!includeHidden) {
    list = list.filter((item) => item.visible !== false);
  }
  if (category && category !== 'All') {
    const target = category.trim().toLowerCase();
    list = list.filter((item) => (item.category || '').toLowerCase() === target);
  }
  return list.sort((a, b) => {
    const orderA = Number.isFinite(Number(a.displayOrder)) ? Number(a.displayOrder) : 999;
    const orderB = Number.isFinite(Number(b.displayOrder)) ? Number(b.displayOrder) : 999;
    if (orderA !== orderB) return orderA - orderB;
    return String(a.id).localeCompare(String(b.id));
  });
}

export function normalizeDateList(dates = []) {
  if (!Array.isArray(dates)) return [];
  const valid = dates
    .map((d) => String(d).trim())
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  return [...new Set(valid)].sort();
}

export function normalizeDoctorSchedule(input = {}, existing = {}) {
  const rawDays = Array.isArray(input.chamberDays) ? input.chamberDays : existing.chamberDays || [];
  const daySet = new Set(rawDays.map((d) => String(d).trim()));
  const chamberDays = ALLOWED_DAYS.filter((day) => daySet.has(day));
  const chamberHours =
    typeof input.chamberHours === 'string'
      ? input.chamberHours.trim()
      : existing.chamberHours || 'By appointment';

  const availableDates =
    input.availableDates !== undefined
      ? normalizeDateList(input.availableDates)
      : normalizeDateList(existing.availableDates || []);
  const closedDates =
    input.closedDates !== undefined
      ? normalizeDateList(input.closedDates)
      : normalizeDateList(existing.closedDates || []);

  const dailySlotLimit = Number.isFinite(Number(input.dailySlotLimit))
    ? Math.max(1, Math.min(200, Math.floor(Number(input.dailySlotLimit))))
    : existing.dailySlotLimit || 25;

  const roomNumber =
    typeof input.roomNumber === 'string'
      ? input.roomNumber.trim()
      : existing.roomNumber || 'Chamber 1';

  const status = ['Active', 'On Leave', 'Visiting Soon'].includes(input.status)
    ? input.status
    : existing.status || 'Active';

  const scheduleNotice =
    typeof input.scheduleNotice === 'string'
      ? input.scheduleNotice.trim()
      : existing.scheduleNotice || 'Call +880 1780-800071 to confirm before travel';

  const dayText = chamberDays.length > 0 ? chamberDays.join(', ') : 'By appointment';
  const schedule = `${dayText} · ${chamberHours}${scheduleNotice ? ` · ${scheduleNotice}` : ''}`;

  return {
    chamberDays,
    chamberHours,
    availableDates,
    closedDates,
    dailySlotLimit,
    roomNumber,
    status,
    scheduleNotice,
    schedule,
  };
}

/**
 * Strictly validates external link URLs (e.g. Google Maps, Facebook) to allow https:// only.
 * Blocks javascript:, data:, http:, and malformed URLs.
 */
export function sanitizeExternalHttpsUrl(url, fallback = '') {
  if (typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

/**
 * Sorts CMS collections (doctors, services, specialties) by numeric displayOrder ascending,
 * preserving original relative sequence for items without an explicit order.
 */
export function sortOrderedItems(items = []) {
  return [...items]
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) => {
      const hasA = Number.isFinite(Number(a.item?.displayOrder));
      const hasB = Number.isFinite(Number(b.item?.displayOrder));
      const orderA = hasA ? Number(a.item.displayOrder) : 10000 + a.idx;
      const orderB = hasB ? Number(b.item.displayOrder) : 10000 + b.idx;
      if (orderA !== orderB) return orderA - orderB;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Validates and normalizes a Hospital Service or Medical Specialty card edited or added from Admin Panel.
 */
export function normalizeServiceItem(input = {}, kind = 'service', existing = {}) {
  const isSpecialty = kind === 'specialty';
  const name =
    typeof input.name === 'string' && input.name.trim()
      ? input.name.trim()
      : existing.name || '';
  if (!name) {
    throw new Error('Service or specialty title is required.');
  }

  const nameBn =
    typeof input.nameBn === 'string'
      ? input.nameBn.trim()
      : existing.nameBn || '';

  const summary =
    typeof input.summary === 'string'
      ? input.summary.trim()
      : existing.summary || '';

  const summaryBn =
    typeof input.summaryBn === 'string'
      ? input.summaryBn.trim()
      : existing.summaryBn || '';

  const fallbackImage = isSpecialty ? '/assets/hero-photo.png' : '/assets/diagnostics-photo.png';
  const image =
    input.image !== undefined
      ? sanitizeImageUrl(input.image, existing.image || fallbackImage)
      : existing.image || fallbackImage;

  const imageAlt =
    typeof input.imageAlt === 'string' && input.imageAlt.trim()
      ? input.imageAlt.trim()
      : existing.imageAlt || name;

  const rawPoints = isSpecialty
    ? input.highlights !== undefined
      ? input.highlights
      : existing.highlights || []
    : input.details !== undefined
      ? input.details
      : existing.details || [];

  const points = Array.isArray(rawPoints)
    ? rawPoints.map((p) => String(p).trim()).filter(Boolean)
    : String(rawPoints)
        .split(/\n/)
        .map((p) => p.trim())
        .filter(Boolean);

  const displayOrder = Number.isFinite(Number(input.displayOrder))
    ? Math.max(1, Math.floor(Number(input.displayOrder)))
    : Number.isFinite(Number(existing.displayOrder))
      ? Math.max(1, Math.floor(Number(existing.displayOrder)))
      : undefined;

  const slug = existing.slug || slugify(input.slug || name);

  if (isSpecialty) {
    const filterTag =
      typeof input.filterTag === 'string' && input.filterTag.trim()
        ? input.filterTag.trim()
        : existing.filterTag || name;
    const filterTagBn =
      typeof input.filterTagBn === 'string'
        ? input.filterTagBn.trim()
        : existing.filterTagBn || '';
    return {
      slug,
      name,
      ...(nameBn ? { nameBn } : {}),
      filterTag,
      ...(filterTagBn ? { filterTagBn } : {}),
      image,
      imageAlt,
      summary,
      ...(summaryBn ? { summaryBn } : {}),
      highlights: points,
      ...(displayOrder !== undefined ? { displayOrder } : {}),
    };
  }

  const category =
    typeof input.category === 'string' && input.category.trim()
      ? input.category.trim()
      : existing.category || 'Hospital Care';
  const categoryBn =
    typeof input.categoryBn === 'string'
      ? input.categoryBn.trim()
      : existing.categoryBn || '';

  return {
    slug,
    name,
    ...(nameBn ? { nameBn } : {}),
    category,
    ...(categoryBn ? { categoryBn } : {}),
    image,
    imageAlt,
    summary,
    ...(summaryBn ? { summaryBn } : {}),
    details: points,
    ...(displayOrder !== undefined ? { displayOrder } : {}),
  };
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Safely deep-merges partial site-content updates onto a known default schema.
 * Rejects unknown keys, prevents prototype pollution, and sanitizes every image and external URL field.
 */
export function mergeSiteContent(base, patch) {
  if (!isPlainObject(base)) return base;
  if (!isPlainObject(patch)) return structuredClone(base);

  const result = {};
  for (const key of Object.keys(base)) {
    const baseVal = base[key];
    const patchVal = Object.prototype.hasOwnProperty.call(patch, key) ? patch[key] : undefined;

    if (patchVal === undefined) {
      result[key] = structuredClone(baseVal);
      continue;
    }

    if (typeof baseVal === 'string') {
      if (key === 'image' || key.endsWith('Image')) {
        result[key] = sanitizeImageUrl(String(patchVal), baseVal);
      } else if (key.endsWith('Url')) {
        result[key] = sanitizeExternalHttpsUrl(String(patchVal), baseVal);
      } else if (key === 'variant') {
        result[key] = ['cerulean', 'berry'].includes(String(patchVal)) ? String(patchVal) : baseVal;
      } else {
        result[key] = typeof patchVal === 'string' ? patchVal.trim().slice(0, 1200) : baseVal;
      }
      continue;
    }

    if (typeof baseVal === 'number') {
      const parsed = Number(patchVal);
      if (Number.isFinite(parsed)) {
        if (key === 'latitude') {
          result[key] = parsed >= -90 && parsed <= 90 ? parsed : baseVal;
        } else if (key === 'longitude') {
          result[key] = parsed >= -180 && parsed <= 180 ? parsed : baseVal;
        } else {
          result[key] = parsed;
        }
      } else {
        result[key] = baseVal;
      }
      continue;
    }

    if (Array.isArray(baseVal)) {
      if (!Array.isArray(patchVal)) {
        result[key] = structuredClone(baseVal);
        continue;
      }
      const template = baseVal[0];
      if (isPlainObject(template)) {
        result[key] = patchVal
          .slice(0, 20)
          .map((item, idx) => mergeSiteContent(baseVal[idx] || template, item));
      } else {
        result[key] = patchVal
          .slice(0, 20)
          .map((item) => String(item).trim())
          .filter(Boolean);
      }
      continue;
    }

    if (isPlainObject(baseVal)) {
      result[key] = mergeSiteContent(baseVal, patchVal);
      continue;
    }

    result[key] = structuredClone(baseVal);
  }

  return result;
}

/**
 * Why a patient cannot book this doctor online on this date, or an empty string.
 * Staff can still add such an appointment in the admin portal.
 */
export function getLeaveMessage(doctor, date) {
  if (doctor?.status === 'On Leave') {
    return 'This doctor is on leave. Please choose another doctor or call the hospital.';
  }
  if (Array.isArray(doctor?.closedDates) && doctor.closedDates.includes(date)) {
    return 'This doctor is not available on this date. Please choose another date.';
  }
  return '';
}
