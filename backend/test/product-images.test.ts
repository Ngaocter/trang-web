import assert from 'node:assert/strict'
import test from 'node:test'
import { isProductImageKey, isUploadedProductImageKey, productImageExtension } from '../src/product-images.js'

test('accepts bundled and generated product image keys only', () => {
  assert.equal(isProductImageKey('imgi_3_product-img-1.jpg'), true)
  assert.equal(isProductImageKey('upload_123e4567-e89b-12d3-a456-426614174000.png'), true)
  assert.equal(isUploadedProductImageKey('upload_123e4567-e89b-12d3-a456-426614174000.webp'), true)
  assert.equal(isProductImageKey('../secret.jpg'), false)
  assert.equal(isProductImageKey('https://example.test/image.jpg'), false)
  assert.equal(isUploadedProductImageKey('imgi_3_product-img-1.jpg'), false)
})

test('accepts only matching JPEG, PNG, and WebP content signatures', () => {
  assert.equal(productImageExtension('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0x00])), 'jpg')
  assert.equal(productImageExtension('image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png')
  assert.equal(productImageExtension('image/webp', Buffer.from('RIFFxxxxWEBPdata')), 'webp')
  assert.equal(productImageExtension('image/png', Buffer.from('not an image')), undefined)
  assert.equal(productImageExtension('image/jpeg', Buffer.from([0x89, 0x50, 0x4e, 0x47])), undefined)
})
