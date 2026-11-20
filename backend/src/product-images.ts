import { fileURLToPath } from 'node:url'

const bundledImageKeys = new Set([
  'imgi_3_product-img-1.jpg',
  'imgi_4_product-img-2.jpg',
  'imgi_5_product-img-3.jpg',
  'imgi_6_product-img-4.jpg',
  'imgi_7_product-img-5.jpg',
  'imgi_18_product-img-6.jpg',
  'imgi_19_product-img-7.jpg',
  'imgi_20_product-img-8.jpg',
  'imgi_21_product-img-9.jpg',
  'imgi_22_product-img-10.jpg',
  'imgi_23_product-img-11.jpg',
  'imgi_24_product-img-12.jpg',
  'imgi_25_product-img-13.jpg',
])

const uploadedImageKeyPattern = /^upload_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp)$/

export const productImageDirectory = fileURLToPath(new URL('../uploads/products/', import.meta.url))

export function isProductImageKey(value: string): boolean {
  return bundledImageKeys.has(value) || uploadedImageKeyPattern.test(value)
}

export function isUploadedProductImageKey(value: string): boolean {
  return uploadedImageKeyPattern.test(value)
}

export function productImageExtension(contentType: string, data: Buffer): 'jpg' | 'png' | 'webp' | undefined {
  if (contentType === 'image/jpeg' && data.length >= 3 &&
      data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg'
  if (contentType === 'image/png' && data.length >= 8 &&
      data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  if (contentType === 'image/webp' && data.length >= 12 &&
      data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  return undefined
}
