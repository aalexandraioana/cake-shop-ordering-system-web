import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LanguageToggle } from '../i18n'
import { en } from '../i18n/en'
import { ro } from '../i18n/ro'
import { resizePhoto } from '../resizePhoto'
import { boxProduct, cakeProduct, json, mockFetch, renderAt } from '../test/helpers'
import Products from './Products'

vi.mock('../resizePhoto', () => ({ resizePhoto: vi.fn() }))

const cake = { ...cakeProduct, active: true, photo_url: '/storage/products/a.jpg' }
const box = { ...boxProduct, active: false }
const menu = (...products: unknown[]) => () => json(200, { products })

const renderProducts = () =>
  renderAt(
    '/produse',
    <>
      <LanguageToggle />
      <Products />
    </>,
  )
const open = async (name: string) => userEvent.click(await screen.findByRole('button', { name: `Modifică: ${name}` }))
const field = (key: keyof typeof ro) => screen.getByLabelText(new RegExp(`^${ro[key]}`))
const save = () => userEvent.click(screen.getByRole('button', { name: ro['products.save'] }))
async function retype(input: HTMLElement, text: string) {
  await userEvent.clear(input)
  if (text) await userEvent.type(input, text)
}
/** The JSON sent by the last call to `METHOD path`. */
function sent(fetchMock: ReturnType<typeof mockFetch>, call: string) {
  const calls = fetchMock.mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}` === call)
  return JSON.parse(String(calls.at(-1)?.[1]?.body))
}
const pick = (file = new File(['x'], 'tort.png', { type: 'image/png' })) =>
  userEvent.upload(screen.getByLabelText(/Alege o fotografie|Schimbă fotografia/), file, { applyAccept: false })

describe('Products (DS-cake-products)', () => {
  beforeEach(() => {
    vi.mocked(resizePhoto).mockReset()
    vi.mocked(resizePhoto).mockResolvedValue(new Blob(['small'], { type: 'image/jpeg' }))
  })

  it('lists every product by category, saying which are hidden or have no photo', async () => {
    mockFetch({ 'GET /api/menu': menu(cake, box) })
    renderProducts()

    const cakes = await screen.findByRole('region', { name: /Torturi/ })
    expect(within(cakes).getByRole('heading', { level: 3, name: 'Tort de test' })).toHaveAttribute('lang', 'ro')
    expect(within(cakes).getByText('12,50 lei / 100 g')).toBeInTheDocument()
    expect(within(cakes).getByText('1 produs')).toBeInTheDocument()
    expect(within(cakes).queryByText(ro['products.no_photo'])).not.toBeInTheDocument()
    const eclairs = screen.getByRole('region', { name: /Eclere/ })
    expect(within(eclairs).getByText('9,00 lei / 100 g · cutie de 600 g')).toBeInTheDocument()
    expect(within(eclairs).getByText(ro['products.hidden'])).toBeInTheDocument()
    expect(within(eclairs).getByText(ro['products.no_photo'])).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Tarte/ })).not.toBeInTheDocument()
  })

  it('says what to do when there are no products yet', async () => {
    mockFetch({ 'GET /api/menu': menu() })
    renderProducts()

    expect(await screen.findByText(ro['products.empty'])).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ro['products.add'] })).toBeInTheDocument()
  })

  it('shows that it is loading, and an error with a way to try again', async () => {
    let calls = 0
    mockFetch({ 'GET /api/menu': () => (++calls === 1 ? json(500) : json(200, { products: [cake] })) })
    renderProducts()
    expect(screen.getByRole('status')).toHaveTextContent(ro['app.loading'])

    expect(await screen.findByRole('alert')).toHaveTextContent(ro['products.load_error'])
    expect(screen.queryByRole('button', { name: ro['products.add'] })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: ro['catalog.retry'] }))

    expect(await screen.findByRole('heading', { level: 3, name: 'Tort de test' })).toBeInTheDocument()
  })

  it('opens a product with its values, its category fixed, and the focus on its title', async () => {
    mockFetch({ 'GET /api/menu': menu(cake, box) })
    renderProducts()

    await open('Eclere de test')

    expect(screen.getByRole('heading', { level: 2, name: 'Eclere de test' })).toHaveFocus()
    expect(field('products.name')).toHaveValue('Eclere de test')
    expect(field('products.price')).toHaveValue('9,00')
    expect(field('products.box_weight')).toHaveValue('600')
    expect(screen.getByRole('checkbox', { name: ro['products.active'] })).not.toBeChecked()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByText(ro['products.category_fixed'])).toBeInTheDocument()
  })

  it.each(['13,75', '13.75', ' 13,75 '])('saves an edit with the price typed as "%s", and shows it in the list', async (typed) => {
    const fetchMock = mockFetch({
      'GET /api/menu': menu(cake),
      'PUT /api/menu/7': () => json(200, { ...cake, name: 'Tort nou', price_per_100g: '13.75' }),
    })
    renderProducts()
    await open('Tort de test')

    await retype(field('products.name'), 'Tort nou')
    await retype(field('products.price'), typed)
    await save()

    expect(await screen.findByRole('status')).toHaveTextContent(ro['products.saved_text'])
    expect(sent(fetchMock, 'PUT /api/menu/7')).toEqual({
      name: 'Tort nou',
      description: cake.description,
      price_per_100g: '13.75',
      box_weight_g: null,
      active: true,
    })
    expect(screen.getByRole('heading', { level: 3, name: 'Tort nou' })).toBeInTheDocument()
    expect(screen.getByText('13,75 lei / 100 g')).toBeInTheDocument()
  })

  it('adds a box: the weight field shows only for boxes, and the product then has its category fixed', async () => {
    const fetchMock = mockFetch({
      'GET /api/menu': menu(cake),
      'POST /api/menu': () => json(201, { ...box, id: 20, active: true }),
    })
    renderProducts()
    await userEvent.click(await screen.findByRole('button', { name: ro['products.add'] }))
    expect(screen.queryByLabelText(new RegExp(ro['products.box_weight']))).not.toBeInTheDocument()

    await userEvent.selectOptions(screen.getByRole('combobox', { name: ro['products.category'] }), 'eclere')
    await userEvent.type(field('products.name'), 'Eclere de test')
    await userEvent.type(field('products.price'), '9')
    await userEvent.type(field('products.box_weight'), '600')
    await save()

    expect(await screen.findByRole('status')).toHaveTextContent(ro['products.saved'])
    expect(sent(fetchMock, 'POST /api/menu')).toEqual({
      category: 'eclere',
      name: 'Eclere de test',
      description: null,
      price_per_100g: '9',
      box_weight_g: 600,
      active: true,
    })
    expect(screen.getByRole('region', { name: 'Eclere 1 produs' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('says a hidden product is not seen by customers after saving it', async () => {
    const fetchMock = mockFetch({ 'GET /api/menu': menu(cake), 'PUT /api/menu/7': () => json(200, { ...cake, active: false }) })
    renderProducts()
    await open('Tort de test')

    await userEvent.click(screen.getByRole('checkbox', { name: ro['products.active'] }))
    await save()

    expect(await screen.findByRole('status')).toHaveTextContent(ro['products.saved_hidden'])
    expect(sent(fetchMock, 'PUT /api/menu/7').active).toBe(false)
    expect(screen.getByText(ro['products.hidden'])).toBeInTheDocument()
  })

  it("marks the fields the server refuses, in the owner's language, and keeps what was typed", async () => {
    mockFetch({
      'GET /api/menu': menu(box),
      'PUT /api/menu/9': () => json(422, { message: 'x', errors: { name: ['required'], price_per_100g: ['price'], box_weight_g: ['box_weight'] } }),
    })
    renderProducts()
    await open('Eclere de test')

    await retype(field('products.name'), '')
    await retype(field('products.price'), '0')
    await retype(field('products.box_weight'), 'mult')
    await save()

    expect(await screen.findByRole('alert')).toHaveTextContent(ro['products.save_failed'])
    expect(field('products.name')).toHaveAccessibleDescription(ro['products.name_error'])
    expect(field('products.name')).toBeInvalid()
    expect(field('products.price')).toHaveAccessibleDescription(ro['products.price_error'])
    expect(field('products.box_weight')).toHaveAccessibleDescription(ro['products.box_weight_error'])
    expect(field('products.price')).toHaveValue('0')
    expect(field('products.box_weight')).toHaveValue('mult')
  })

  it('says why when the save fails for another reason, and keeps what was typed', async () => {
    mockFetch({ 'GET /api/menu': menu(cake), 'PUT /api/menu/7': () => Promise.reject(new TypeError('offline')) })
    renderProducts()
    await open('Tort de test')
    await retype(field('products.name'), 'Tort nou')
    await save()

    expect(await screen.findByRole('alert')).toHaveTextContent(ro['error.network'])
    expect(field('products.name')).toHaveValue('Tort nou')
    expect(screen.getByRole('button', { name: ro['products.save'] })).toBeEnabled()
  })

  it('does not save twice while saving', async () => {
    const fetchMock = mockFetch({ 'GET /api/menu': menu(cake), 'PUT /api/menu/7': () => new Promise<Response>(() => {}) })
    renderProducts()
    await open('Tort de test')
    await save()

    expect(await screen.findByRole('button', { name: ro['products.saving'] })).toBeDisabled()
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(1)
  })

  it('shrinks the photo, then uploads it after the product is saved', async () => {
    const fetchMock = mockFetch({
      'GET /api/menu': menu({ ...cake, photo_url: null }),
      'PUT /api/menu/7': () => json(200, { ...cake, photo_url: null }),
      'POST /api/menu/7/photo': () => json(200, cake),
    })
    renderProducts()
    await open('Tort de test')
    await pick()
    expect(await screen.findByText('Aleasă: tort.png')).toBeInTheDocument()
    await save()

    expect(await screen.findByRole('status')).toHaveTextContent(ro['products.saved'])
    const body = fetchMock.mock.calls.find(([url]) => url === '/api/menu/7/photo')?.[1]?.body as FormData
    expect((body.get('photo') as File).type).toBe('image/jpeg')
    expect(resizePhoto).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(ro['products.no_photo'])).not.toBeInTheDocument()
  })

  it('refuses a file that is not a photo, by its type or because it cannot be read', async () => {
    mockFetch({ 'GET /api/menu': menu(cake) })
    renderProducts()
    await open('Tort de test')

    await pick(new File(['x'], 'meniu.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText(ro['products.photo_error'])).toBeInTheDocument()
    expect(resizePhoto).not.toHaveBeenCalled()

    vi.mocked(resizePhoto).mockRejectedValueOnce(new Error('no image'))
    await pick()
    await waitFor(() => expect(resizePhoto).toHaveBeenCalledTimes(1))
    expect(await screen.findByText(ro['products.photo_error'])).toBeInTheDocument()
    expect(screen.queryByText('Aleasă: tort.png')).not.toBeInTheDocument()
  })

  it('when only the photo fails, says the rest is saved and sends only the photo again', async () => {
    let uploads = 0
    const fetchMock = mockFetch({
      'GET /api/menu': menu(),
      'POST /api/menu': () => json(201, { ...cake, photo_url: null }),
      'POST /api/menu/7/photo': () => (++uploads === 1 ? json(500) : json(200, cake)),
    })
    renderProducts()
    await userEvent.click(await screen.findByRole('button', { name: ro['products.add'] }))
    await userEvent.type(field('products.name'), 'Tort de test')
    await userEvent.type(field('products.price'), '12,50')
    await pick()
    await save()

    expect(await screen.findByRole('alert')).toHaveTextContent(ro['products.photo_failed'])
    await userEvent.click(screen.getByRole('button', { name: ro['products.photo_retry'] }))

    expect(await screen.findByRole('status')).toHaveTextContent(ro['products.saved'])
    expect(uploads).toBe(2)
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/menu')).toHaveLength(2) // the list and one add
  })

  it('puts the focus on the save button when the retry button it was on goes away', async () => {
    let uploads = 0
    mockFetch({
      'GET /api/menu': menu(cake),
      'PUT /api/menu/7': () => json(200, cake),
      'POST /api/menu/7/photo': () => (++uploads === 1 ? json(500) : json(200, cake)),
    })
    renderProducts()
    await open('Tort de test')
    await pick()
    await save()
    await userEvent.click(await screen.findByRole('button', { name: ro['products.photo_retry'] }))

    expect(await screen.findByRole('status')).toHaveTextContent(ro['products.saved'])
    expect(screen.getByRole('button', { name: ro['products.save'] })).toHaveFocus()
  })

  it('announces a chosen and a refused photo', async () => {
    mockFetch({ 'GET /api/menu': menu(cake) })
    renderProducts()
    await open('Tort de test')
    const note = screen.getByText(ro['products.photo_hint'])
    expect(note).toHaveAttribute('aria-live', 'polite')

    // The same element changes its text: a region added together with its text may not be read.
    await pick()
    await waitFor(() => expect(note).toHaveTextContent('Aleasă: tort.png'))
    await pick(new File(['x'], 'meniu.pdf', { type: 'application/pdf' }))
    await waitFor(() => expect(note).toHaveTextContent(ro['products.photo_error']))
  })

  it("names the open product's button as it reads, and loads the list's photos as they near the screen", async () => {
    mockFetch({ 'GET /api/menu': menu(cake) })
    const { container } = renderProducts()
    await open('Tort de test')

    expect(screen.getByRole('button', { name: 'Deschis: Tort de test' })).toHaveTextContent(ro['products.opened'])
    expect(container.querySelector('.row img')).toHaveAttribute('loading', 'lazy')
  })

  it('asks to save or cancel unsaved changes before opening another product', async () => {
    mockFetch({ 'GET /api/menu': menu(cake, box) })
    renderProducts()
    await open('Tort de test')
    await retype(field('products.name'), 'Tort nou')

    await open('Eclere de test')
    expect(screen.getByRole('alert')).toHaveTextContent(ro['products.unsaved'])
    expect(field('products.name')).toHaveValue('Tort nou')

    await userEvent.click(screen.getByRole('button', { name: ro['products.cancel'] }))
    await open('Eclere de test')
    expect(field('products.name')).toHaveValue('Eclere de test')
  })

  it('closes the form with the focus back on the product it came from', async () => {
    mockFetch({ 'GET /api/menu': menu(cake, box) })
    renderProducts()
    await open('Eclere de test')

    await userEvent.click(screen.getByRole('button', { name: ro['products.cancel'] }))

    expect(screen.queryByRole('heading', { level: 2, name: 'Eclere de test' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Modifică: Eclere de test' })).toHaveFocus()
  })

  it('shows everything in English, product names stay Romanian (D-030)', async () => {
    mockFetch({ 'GET /api/menu': menu(cake) })
    renderProducts()
    await userEvent.click(screen.getByRole('button', { name: 'English' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Edit: Tort de test' }))

    expect(screen.getByLabelText(/^Price/)).toHaveValue('12.50')
    expect(screen.getByText(en['products.category_fixed'])).toBeInTheDocument()
    expect(screen.getByRole('button', { name: en['products.save'] })).toBeInTheDocument()
  })
})
