const jpegPrefix = "data:image/jpeg;base64,";

async function encodePhoto(file) {
  if (file.size > 15 * 1024 * 1024 || !/^(image\/(jpeg|png|webp))?$/.test(file.type)) throw new Error("Unsupported photo");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 48_000_000) throw new Error("Photo dimensions");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [.82, .65, .48, .32, .2]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.startsWith(jpegPrefix) && data.length <= 245760 + jpegPrefix.length) return data.slice(jpegPrefix.length);
    }
    throw new Error("Photo too large");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function encodePhotos(files) {
  if (files.length > 3) throw new Error("Too many photos");
  const photos = [];
  for (const file of files) photos.push(await encodePhoto(file));
  return photos;
}

export async function submitReview(form, endpoint, labels) {
  const result = form.querySelector("[data-result]");
  const files = form.querySelector("[data-photos]");
  const payload = Object.fromEntries(new FormData(form));
  payload.rating = Number(payload.rating);
  payload.language = labels.language.toLowerCase().startsWith("fr") ? "fr" : "en";
  if (files) files.disabled = true;
  result.hidden = true;
  try {
    if (files?.files.length) {
      try {
        payload.photos = await encodePhotos(files.files);
      } catch {
        result.textContent = labels.photoError;
        return;
      }
    }
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.ok) {
      result.textContent = labels.sent;
      form.reset();
    } else {
      const failure = await response.json().catch(() => ({}));
      result.textContent = response.status === 429 ? labels.duplicate :
        failure.error === "photos" ? labels.photoError : labels.error;
    }
  } catch {
    result.textContent = labels.error;
  } finally {
    result.hidden = false;
    if (files) files.disabled = false;
  }
}

export function gallery(ids, endpoint, label) {
  const element = document.createElement("div");
  element.className = "review-reviews__photos";
  ids.forEach((id, index) => {
    const link = document.createElement("a");
    const image = document.createElement("img");
    const url = new URL(endpoint, location.origin);
    url.searchParams.set("photo", id);
    image.src = link.href = url.href;
    image.alt = label.replace("%number%", index + 1);
    image.loading = "lazy";
    image.width = image.height = 96;
    link.target = "_blank";
    link.rel = "noopener";
    link.append(image);
    element.append(link);
  });
  return element;
}
