/**
 * Free OpenStreetMap Nominatim reverse-geocoding helper (no paid API keys required).
 * Returns a concise human-readable stop/location name and full address.
 */
export async function reverseGeocodeLocation(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) {
    return { name: '', address: '' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      nLat
    )}&lon=${encodeURIComponent(nLng)}&zoom=17&addressdetails=1`;

    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Reverse geocode HTTP ${response.status}`);
    }

    const data = await response.json();
    const addr = data.address || {};

    const primaryName =
      data.name ||
      addr.amenity ||
      addr.bus_stop ||
      addr.road ||
      addr.neighbourhood ||
      addr.suburb ||
      addr.village ||
      addr.town ||
      addr.city ||
      '';

    const secondaryArea =
      addr.suburb ||
      addr.neighbourhood ||
      addr.city_district ||
      addr.town ||
      addr.city ||
      '';

    let conciseName = primaryName;
    if (
      primaryName &&
      secondaryArea &&
      !primaryName.toLowerCase().includes(secondaryArea.toLowerCase())
    ) {
      conciseName = `${primaryName}, ${secondaryArea}`;
    }

    return {
      name: conciseName || `Stop (${nLat.toFixed(4)}, ${nLng.toFixed(4)})`,
      address: data.display_name || conciseName || '',
    };
  } catch {
    return {
      name: `Stop (${nLat.toFixed(4)}, ${nLng.toFixed(4)})`,
      address: `${nLat.toFixed(5)}, ${nLng.toFixed(5)}`,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

