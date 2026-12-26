const HOSPITAL = { latitude: 24.5156353, longitude: 88.8475639 };
// The website first came with this position, which is about 9 km from the hospital
const OLD_POSITION = { latitude: 24.5969, longitude: 88.8311 };
const GOOGLE_LISTING = 'Royal Ultrasound & Hospital, Taherpur';

const isAt = (place, position) =>
  place.latitude === position.latitude && place.longitude === position.longitude;

/**
 * Address of the embedded Google map. It shows the hospital's Google Maps listing, with its
 * rating and a directions button, or a pin when staff have set another position.
 */
export function buildMapEmbedUrl(location, lang = 'en') {
  let place = { latitude: Number(location?.latitude), longitude: Number(location?.longitude) };
  if (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude) || isAt(place, OLD_POSITION)) {
    place = HOSPITAL;
  }
  const position = `${place.latitude},${place.longitude}`;
  const params = new URLSearchParams({
    q: isAt(place, HOSPITAL) ? GOOGLE_LISTING : position,
    ll: position,
    z: '16',
    hl: lang,
    output: 'embed',
  });
  return `https://www.google.com/maps?${params}`;
}
