export function downloadText(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  revokeLater(url);
}

// Revoking synchronously after click() can cancel the download in some
// browsers before it starts reading the blob.
function revokeLater(url: string) {
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadPng(filename: string, svg: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const scale = 2;
      const width = Math.max(1, image.width);
      const height = Math.max(1, image.height);
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(url);
        reject(new Error("Canvas export is unavailable in this browser."));
        return;
      }
      context.scale(scale, scale);
      context.fillStyle = "#f8fafc";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0);
      canvas.toBlob((png) => {
        URL.revokeObjectURL(url);
        if (!png) {
          reject(new Error("PNG export failed."));
          return;
        }
        const pngUrl = URL.createObjectURL(png);
        const anchor = document.createElement("a");
        anchor.href = pngUrl;
        anchor.download = filename;
        anchor.click();
        revokeLater(pngUrl);
        resolve();
      }, "image/png");
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The diagram SVG could not be rasterized."));
    };
    image.src = url;
  });
}
