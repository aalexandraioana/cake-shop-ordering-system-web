const MAX_SIDE = 1600
const QUALITY = 0.85

/**
 * A photo made small enough before it is uploaded, a product's (D-039) or a customer's (D-037): at most 1600 px on the long side,
 * never enlarged, as JPEG. The browser turns it the right way up (EXIF). Rejects when the file is not an image.
 */
export async function resizePhoto(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('no 2d canvas')
    // JPEG has no transparency: a cut-out PNG gets a white background, not a black one.
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('the photo could not be saved'))), 'image/jpeg', QUALITY),
    )
  } finally {
    image.close()
  }
}
