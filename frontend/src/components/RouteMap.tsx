import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import type { RouteStop } from '../api'

/** The shop (D-026), the same point as the server's RoutePlanner::SHOP. */
const SHOP: L.LatLngTuple = [45.760752, 24.146758]

export interface RouteMapProps {
  stops: RouteStop[]
  /** The order being delivered now. */
  current: number | undefined
  label: string
}

// The courier's map (D-007, D-022): the shop and the numbered stops, joined by straight lines in the order to visit
// them. It repeats the list next to it, so it is one picture for screen readers and takes no keyboard focus.
export default function RouteMap({ stops, current, label }: RouteMapProps) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const drawn = useRef<L.LayerGroup | null>(null)

  useEffect(() => {
    const created = L.map(box.current!, {
      attributionControl: false, // the credit is under the map, translated
      zoomControl: false,
      keyboard: false,
      scrollWheelZoom: false,
      // On a phone one finger scrolls the page, two fingers move the map.
      dragging: !L.Browser.mobile,
    })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(created)
    map.current = created
    drawn.current = L.layerGroup().addTo(created)
    return () => {
      created.remove()
      map.current = null
    }
  }, [])

  const points = stops.flatMap((s) => (s.lat === null || s.lng === null ? [] : [{ stop: s, at: [s.lat, s.lng] as L.LatLngTuple }]))
  const places = JSON.stringify(points.map((p) => p.at))

  // The view is set only when the places change, so a stop marked does not move the map.
  useEffect(() => {
    map.current?.fitBounds([SHOP, ...(JSON.parse(places) as L.LatLngTuple[])], { padding: [28, 28], maxZoom: 15, animate: false })
  }, [places])

  useEffect(() => {
    const layer = drawn.current
    if (!layer) return
    layer.clearLayers()
    const all = [SHOP, ...points.map((p) => p.at)]
    const done = points.filter((p) => p.stop.state !== 'next').length
    L.polyline(all.slice(done), { className: 'line' }).addTo(layer)
    if (done > 0) L.polyline(all.slice(0, done + 1), { className: 'line done' }).addTo(layer)
    L.marker(SHOP, { icon: L.divIcon({ className: 'shop', iconSize: [16, 16] }), interactive: false, keyboard: false }).addTo(layer)
    for (const { stop, at } of points) {
      const look = stop.state === 'delivered' ? ' ok' : stop.state === 'problem' ? ' issue' : stop.order_id === current ? ' now' : ''
      const icon = L.divIcon({ className: `pin${look}`, html: String(stop.position), iconSize: [26, 26] })
      // The current stop stays on top where two are close together.
      L.marker(at, { icon, interactive: false, keyboard: false, zIndexOffset: look === ' now' ? 1000 : 0 }).addTo(layer)
    }
  })

  return <div className="tiles" ref={box} role="img" aria-label={label} />
}
