import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ro } from '../i18n/ro'
import { deletePhoto, readPhoto, savePhoto } from '../photos'
import { catalogBody, json, mockFetch, renderAt } from '../test/helpers'
import Product from './Product'

vi.mock('../photos', () => ({
  savePhoto: vi.fn(async () => {}),
  deletePhoto: vi.fn(async () => {}),
  clearPhotos: vi.fn(async () => {}),
  readPhoto: vi.fn(async () => undefined),
}))

const CAKE = '/api/catalog/7/estimate'
const BOX = '/api/catalog/9/estimate'
const est = (estimate: string, extras = '0.00') => () => json(200, { price_per_100g: '12.50', extras, estimate })

function renderProduct(id: number, routes: Record<string, () => Response | Promise<Response>>) {
  const fetchMock = mockFetch({ 'GET /api/catalog': () => json(200, catalogBody()), ...routes })
  renderAt(
    `/catalog/${id}`,
    <>
      <Routes>
        <Route path="/catalog/:id" element={<Product />} />
      </Routes>
    </>,
  )
  return fetchMock
}

const basket = () => JSON.parse(localStorage.getItem('cake.basket.v1') ?? '[]')

describe('Product page: a cake (DS-cake-order)', () => {
  beforeEach(() => localStorage.clear())

  it('shows the cake with its category, description and price per 100 g', async () => {
    renderProduct(7, { [`GET ${CAKE}?weight_g=2000&figurines=0`]: est('250.00') })

    expect(await screen.findByRole('heading', { level: 1, name: 'Tort de test' })).toBeInTheDocument()
    expect(screen.getByText(ro['category.cake'])).toBeInTheDocument()
    expect(screen.getByText('Blat de cacao și cremă de vanilie.')).toBeInTheDocument()
    expect(screen.getByText('12,50 lei / 100 g')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['nav.catalog'] })).toHaveAttribute('href', '/catalog')
  })

  it('shows the estimate the server computed, and asks again when the weight or figurines change (D-012)', async () => {
    const fetchMock = renderProduct(7, {
      [`GET ${CAKE}?weight_g=2000&figurines=0`]: est('250.00'),
      [`GET ${CAKE}?weight_g=2100&figurines=0`]: est('262.50'),
      [`GET ${CAKE}?weight_g=2100&figurines=1`]: est('297.50', '35.00'),
    })
    const user = userEvent.setup()

    expect(await screen.findByText('≈ 250,00 lei')).toBeInTheDocument()
    expect(screen.getByText('Tort, 2,0 kg')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: ro['product.more'] }))
    expect(await screen.findByText('≈ 262,50 lei')).toBeInTheDocument()
    expect(screen.getByText('Tort, 2,1 kg')).toBeInTheDocument()

    await user.click(screen.getByLabelText(new RegExp(ro['product.figurines'])))
    expect(await screen.findByText('≈ 297,50 lei')).toBeInTheDocument()
    expect(screen.getByText('35,00 lei')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('price'))).toBe(false)
  })

  it('keeps the weight between 1.5 and 4 kg', async () => {
    renderProduct(7, {})
    const user = userEvent.setup()
    await screen.findByRole('heading', { level: 1, name: 'Tort de test' })
    const less = screen.getByRole('button', { name: ro['product.less'] })
    const more = screen.getByRole('button', { name: ro['product.more'] })

    for (let i = 0; i < 6; i++) await user.click(less)
    expect(screen.getByText('1,5 kg', { selector: 'output' })).toBeInTheDocument()
    expect(less).toBeDisabled()

    for (let i = 0; i < 30; i++) if (!(more as HTMLButtonElement).disabled) await user.click(more)
    expect(screen.getByText('4,0 kg', { selector: 'output' })).toBeInTheDocument()
    expect(more).toBeDisabled()
  })

  it('shows a dash when the estimate cannot be had', async () => {
    renderProduct(7, { [`GET ${CAKE}?weight_g=2000&figurines=0`]: () => json(500) })

    expect(await screen.findByText('≈ — lei')).toBeInTheDocument()
  })

  it('adds the cake with its options to the order kept in the browser', async () => {
    renderProduct(7, { [`GET ${CAKE}?weight_g=2000&figurines=0`]: est('250.00') })
    const user = userEvent.setup()
    await screen.findByRole('heading', { level: 1, name: 'Tort de test' })

    await user.type(screen.getByLabelText(new RegExp(ro['product.message'])), 'La mulți ani, Ioana!')
    await user.type(screen.getByLabelText(new RegExp(ro['product.notes'])), 'Fără nuci')
    await user.click(screen.getByRole('button', { name: ro['product.add'] }))

    expect(await screen.findByText(ro['product.added'])).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: ro['product.add'] })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['product.see_order'] })).toHaveAttribute('href', '/comanda')
    expect(basket()).toEqual([
      expect.objectContaining({ product_id: 7, weight_g: 2000, message: 'La mulți ani, Ioana!', figurines: false, notes: 'Fără nuci' }),
    ])
  })

  it('accepts a JPEG, PNG or WebP photo up to 10 MB and keeps it with the cake (D-037)', async () => {
    renderProduct(7, { [`GET ${CAKE}?weight_g=2000&figurines=0`]: est('250.00') })
    const user = userEvent.setup({ applyAccept: false })
    await screen.findByRole('heading', { level: 1, name: 'Tort de test' })
    const input = screen.getByLabelText(ro['product.photo_pick'])
    expect(input).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp')

    await user.upload(input, new File(['gif'], 'tort.gif', { type: 'image/gif' }))
    expect(screen.getByText(ro['product.photo_error'])).toBeInTheDocument()

    const big = new File(['x'], 'mare.jpg', { type: 'image/jpeg' })
    Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 })
    await user.upload(input, big)
    expect(screen.getByText(ro['product.photo_error'])).toBeInTheDocument()

    await user.upload(input, new File(['jpg'], 'tort.jpg', { type: 'image/jpeg' }))
    expect(screen.queryByText(ro['product.photo_error'])).not.toBeInTheDocument()
    expect(screen.getByText('Aleasă: tort.jpg')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: ro['product.add'] }))
    await waitFor(() => expect(basket()).toHaveLength(1))
    expect(basket()[0].photo).toBe(true)
    expect(savePhoto).toHaveBeenCalledWith(basket()[0].key, expect.objectContaining({ name: 'tort.jpg' }))
  })

  it('waits and asks once more when the limit is reached (C-003)', async () => {
    let calls = 0
    renderProduct(7, {
      [`GET ${CAKE}?weight_g=2000&figurines=0`]: () =>
        ++calls === 1 ? new Response(null, { status: 429, headers: { 'Retry-After': '1' } }) : est('250.00')(),
    })

    await waitFor(() => expect(calls).toBe(1), { timeout: 2000 })
    expect(screen.getByText('≈ … lei')).toBeInTheDocument()
    expect(await screen.findByText('≈ 250,00 lei', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(calls).toBe(2)
  })

  it('never shows the old estimate next to a new weight', async () => {
    renderProduct(7, { [`GET ${CAKE}?weight_g=2000&figurines=0`]: est('250.00') })
    await screen.findByText('≈ 250,00 lei')

    await userEvent.setup().click(screen.getByRole('button', { name: ro['product.more'] }))

    expect(screen.getByText('Tort, 2,1 kg')).toBeInTheDocument()
    expect(screen.queryByText('≈ 250,00 lei')).not.toBeInTheDocument()
  })

  it('marks the Romanian texts and keeps the estimate a valid list', async () => {
    renderProduct(7, { [`GET ${CAKE}?weight_g=2000&figurines=0`]: est('250.00') })

    expect(await screen.findByRole('heading', { level: 1, name: 'Tort de test' })).toHaveAttribute('lang', 'ro')
    expect(screen.getByText('Blat de cacao și cremă de vanilie.')).toHaveAttribute('lang', 'ro')
    expect(document.querySelectorAll('dl > :not(dt, dd)')).toHaveLength(0)
  })

  it('shows the 404 page for a product that is not on sale', async () => {
    renderProduct(999, {})

    expect(await screen.findByRole('heading', { level: 1, name: ro['notfound.title'] })).toBeInTheDocument()
  })
})

describe('Product page: a box (DS-cake-box)', () => {
  beforeEach(() => localStorage.clear())

  it('asks only for the number of boxes and notes, at least 1 box, and shows the estimate', async () => {
    renderProduct(9, {
      [`GET ${BOX}?boxes=2`]: est('108.00'),
      [`GET ${BOX}?boxes=1`]: est('54.00'),
    })
    const user = userEvent.setup()

    expect(await screen.findByRole('heading', { level: 1, name: 'Eclere de test' })).toBeInTheDocument()
    expect(screen.queryByLabelText(new RegExp(ro['product.message']))).not.toBeInTheDocument()
    expect(screen.queryByLabelText(ro['product.photo_pick'])).not.toBeInTheDocument()
    expect(screen.queryByLabelText(new RegExp(ro['product.figurines']))).not.toBeInTheDocument()
    expect(await screen.findByText('≈ 108,00 lei')).toBeInTheDocument()
    expect(screen.getByText('Eclere de test, 2 cutii')).toBeInTheDocument()

    const fewer = screen.getByRole('button', { name: ro['product.fewer'] })
    await user.click(fewer)
    expect(await screen.findByText('≈ 54,00 lei')).toBeInTheDocument()
    expect(screen.getByText('Eclere de test, 1 cutie')).toBeInTheDocument()
    expect(fewer).toBeDisabled()

    await user.click(screen.getByRole('button', { name: ro['product.add'] }))
    await waitFor(() => expect(basket()).toEqual([expect.objectContaining({ product_id: 9, boxes: 1, notes: '' })]))
  })
})

describe('Product page: changing a cake already in the order (DS-cake-order ?state=edit)', () => {
  const line = { key: 'cake-1', product_id: 7, weight_g: 2500, message: 'La mulți ani, Ana!', figurines: true, notes: 'Figurina să fie un iepuraș.', photo: true }
  const box = { key: 'box-1', product_id: 9, boxes: 2, notes: '' }

  function renderEdit(path: string) {
    localStorage.setItem('cake.basket.v1', JSON.stringify([line, box]))
    mockFetch({
      'GET /api/catalog': () => json(200, catalogBody()),
      [`GET ${CAKE}?weight_g=2500&figurines=1`]: est('347.50', '35.00'),
      [`GET ${CAKE}?weight_g=2600&figurines=1`]: est('360.00', '35.00'),
      [`GET ${CAKE}?weight_g=2000&figurines=0`]: est('250.00'),
    })
    renderAt(
      path,
      <Routes>
        <Route path="/catalog/:id" element={<Product />} />
        <Route path="/comanda" element={<p>the order</p>} />
      </Routes>,
    )
  }

  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    vi.mocked(readPhoto).mockResolvedValue(new File(['jpg'], 'tort.jpg', { type: 'image/jpeg' }))
  })

  it('fills in the cake as it is in the order, with its photo, and leads back to the order', async () => {
    renderEdit('/catalog/7?linie=cake-1')

    expect(await screen.findByText('2,5 kg', { selector: 'output' })).toBeInTheDocument()
    expect(screen.getByLabelText(new RegExp(ro['product.message']))).toHaveValue('La mulți ani, Ana!')
    expect(screen.getByLabelText(new RegExp(ro['product.figurines']))).toBeChecked()
    expect(screen.getByLabelText(new RegExp(ro['product.notes']))).toHaveValue('Figurina să fie un iepuraș.')
    expect(await screen.findByText('Aleasă: tort.jpg')).toBeInTheDocument()
    expect(readPhoto).toHaveBeenCalledWith('cake-1')
    expect(screen.getByLabelText(ro['product.photo_pick_other'])).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ro['product.photo_remove'] })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['product.back_order'] })).toHaveAttribute('href', '/comanda')
    expect(screen.getByRole('link', { name: ro['product.cancel'] })).toHaveAttribute('href', '/comanda')
    expect(screen.queryByRole('button', { name: ro['product.add'] })).not.toBeInTheDocument()
  })

  it('saves the changes in the same line and goes back to the order', async () => {
    renderEdit('/catalog/7?linie=cake-1')
    const user = userEvent.setup()
    await screen.findByText('2,5 kg', { selector: 'output' })

    await user.click(screen.getByRole('button', { name: ro['product.more'] }))
    const message = screen.getByLabelText(new RegExp(ro['product.message']))
    await user.clear(message)
    await user.type(message, 'Pentru Ioana')
    await user.click(screen.getByRole('button', { name: ro['product.save'] }))

    expect(await screen.findByText('the order')).toBeInTheDocument()
    expect(basket()).toEqual([{ ...line, weight_g: 2600, message: 'Pentru Ioana' }, box])
    expect(savePhoto).not.toHaveBeenCalled()
    expect(deletePhoto).not.toHaveBeenCalled()
  })

  it('takes the photo off the cake when it is removed', async () => {
    renderEdit('/catalog/7?linie=cake-1')
    const user = userEvent.setup()
    await screen.findByText('Aleasă: tort.jpg')

    await user.click(screen.getByRole('button', { name: ro['product.photo_remove'] }))
    expect(screen.queryByText('Aleasă: tort.jpg')).not.toBeInTheDocument()
    expect(screen.getByLabelText(ro['product.photo_pick'])).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: ro['product.save'] }))

    expect(await screen.findByText('the order')).toBeInTheDocument()
    expect(basket()[0]).not.toHaveProperty('photo')
    expect(deletePhoto).toHaveBeenCalledWith('cake-1')
  })

  it('replaces the photo with a new one', async () => {
    renderEdit('/catalog/7?linie=cake-1')
    const user = userEvent.setup({ applyAccept: false })
    await screen.findByText('Aleasă: tort.jpg')

    await user.upload(screen.getByLabelText(ro['product.photo_pick_other']), new File(['png'], 'alta.png', { type: 'image/png' }))
    expect(screen.getByText('Aleasă: alta.png')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: ro['product.save'] }))

    expect(await screen.findByText('the order')).toBeInTheDocument()
    expect(savePhoto).toHaveBeenCalledWith('cake-1', expect.objectContaining({ name: 'alta.png' }))
  })

  it.each([
    ['a line that is no longer in the order', '/catalog/7?linie=gone'],
    ['a line of another product', '/catalog/7?linie=box-1'],
  ])('shows the normal page for %s', async (_, path) => {
    renderEdit(path)

    expect(await screen.findByRole('button', { name: ro['product.add'] })).toBeInTheDocument()
    expect(screen.getByText('2,0 kg', { selector: 'output' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: ro['nav.catalog'] })).toHaveAttribute('href', '/catalog')
  })

  it('keeps the message within 100 characters (Q-027)', async () => {
    renderEdit('/catalog/7?linie=cake-1')

    expect(await screen.findByLabelText(new RegExp(ro['product.message']))).toHaveAttribute('maxlength', '100')
  })
})
