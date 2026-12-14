/**
 * Chargement du logo d'établissement pour les exports PDF (jsPDF).
 *
 * Le fichier peut être un PNG, JPEG, WebP ou SVG : on le rasterise via un
 * canvas afin de toujours fournir à jsPDF un PNG valide accompagné de son
 * ratio largeur / hauteur.
 */
export type LoadedLogo = {
  dataUrl: string;
  format: "PNG";
  ratio: number;
};

export async function loadPdfLogo(url?: string | null): Promise<LoadedLogo | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { mode: "cors" });
    if (!response.ok) return null;
    const blob = await response.blob();

    const sourceUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Logo illisible"));
      reader.readAsDataURL(blob);
    });
    if (!sourceUrl) return null;

    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Logo invalide"));
      img.src = sourceUrl;
    });

    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;
    if (!naturalWidth || !naturalHeight) return null;

    const maxSide = 900;
    const scale = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;

    // Fond blanc : un logo transparent reste lisible sur le document.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/png");
    const ratio = canvas.width / Math.max(1, canvas.height);
    if (!dataUrl || !Number.isFinite(ratio) || ratio <= 0) return null;
    return { dataUrl, format: "PNG", ratio };
  } catch {
    return null;
  }
}

/** Dimensions d'affichage du logo, ratio préservé et largeur plafonnée. */
export function fitLogoBox(
  logo: LoadedLogo | null,
  innerWidth: number,
  maxHeight = 10,
  maxWidthRatio = 0.5,
): { width: number; height: number } {
  if (!logo) return { width: 0, height: 0 };
  let height = maxHeight;
  let width = height * logo.ratio;
  const maxWidth = innerWidth * maxWidthRatio;
  if (width > maxWidth) {
    width = maxWidth;
    height = width / logo.ratio;
  }
  return { width, height };
}
