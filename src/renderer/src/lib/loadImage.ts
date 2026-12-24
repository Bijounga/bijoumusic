/** The picture behind a URL, ready to draw; null without one, or when it's broken. */
export function loadImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)
  const image = new Image()
  image.src = url
  return image.decode().then(
    () => (image.naturalWidth > 0 ? image : null),
    () => null
  )
}
