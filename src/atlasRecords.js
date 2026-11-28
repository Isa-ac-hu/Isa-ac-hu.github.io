export function photoEntries(place) {
  const items = place.photos ?? place.img ?? [];
  return (Array.isArray(items) ? items : [items]).map((item) =>
    typeof item === 'string' ? { file: item } : item);
}

// Legacy identity uses original source values, never an edited name or coordinates.
export function atlasEntries(legacy, imported) {
  const occurrences = new Map();
  return [...legacy, ...imported].map((source, index) => {
    const base = index < legacy.length
      ? 'legacy:' + (photoEntries(source)[0]?.file ?? source.name)
      : 'import:' + source.id;
    const occurrence = occurrences.get(base) ?? 0;
    occurrences.set(base, occurrence + 1);
    return { key: JSON.stringify([base, occurrence]), source };
  });
}

export function keyedPhotos(source) {
  const occurrences = new Map();
  return photoEntries(source).map((photo) => {
    const base = photo.sha256 ?? photo.file;
    const occurrence = occurrences.get(base) ?? 0;
    occurrences.set(base, occurrence + 1);
    return { key: JSON.stringify([base, occurrence]), photo };
  });
}

export function mergeAtlasEntry({ key, source }, overrides) {
  const change = overrides[key];
  if (!change) return source;
  const result = { ...source, ...change.place };
  if (change.photos) {
    result.photos = keyedPhotos(source).map(({ key: photoKey, photo }) => {
      const patch = change.photos[photoKey];
      if (!patch) return photo;
      const { description, ...fields } = patch;
      return { ...photo, ...fields, ...(description !== undefined && { description }) };
    });
  }
  return result;
}

export function photoDetails(place, photo) {
  const legacy = !place.photos || (place.img && !photo.sha256);
  return {
    caption: legacy ? photo.description ?? photo.caption ?? place.desc ?? place.caption ?? '' : photo.caption ?? '',
    date: photo.date ?? (legacy ? place.date : undefined) ?? '',
    area: photo.area ?? place.area ?? '',
    album: photo.album ?? '',
    description: legacy && (place.desc !== undefined || photo.description !== undefined),
  };
}
