# Delivery zone boundaries

`delivery-zones.geojson` holds the official boundaries of the three delivery zones (D-019, D-033):
the administrative units in OpenStreetMap, as Nominatim returned them, unsimplified.
`DeliveryZonesSeeder` reads it into the `delivery_zones` table (D-002) on every `db:seed`.

The seeder keeps only each unit's largest part, by the area of its outer ring (D-033). The file stays as
downloaded: Sibiu's relation also has a separate mountain part, Păltiniș, which the shop does not deliver to
for free (Q-026), so it is not a zone.

| Zone | OSM relation | admin_level | Geometry |
|---|---|---|---|
| Sibiu (municipality) | [9846497](https://www.openstreetmap.org/relation/9846497) | 8 | MultiPolygon: 2 separate parts, no holes; the zone is the 769-point main part, Păltiniș (283 points) is dropped |
| Șelimbăr (commune, with its villages) | [9982546](https://www.openstreetmap.org/relation/9982546) | 8 | Polygon: 644 points, no holes |
| Cisnădie (town, with Cisnădioara) | [9982544](https://www.openstreetmap.org/relation/9982544) | 8 | Polygon: 1957 points, no holes |

## Source
- **URL:** `https://nominatim.openstreetmap.org/lookup?osm_ids=R9846497,R9982546,R9982544&polygon_geojson=1&format=geojson`
- **Downloaded:** 2026-12-13, in one request, saved as received (88,396 bytes)
- **sha256:** `e6c2696f3767f23a65b9623590b324cd3d45dae133301499b9e1adaaecccf5d3`
- **Licence:** © OpenStreetMap contributors, available under the Open Database License (ODbL) 1.0, https://www.openstreetmap.org/copyright

## Refresh
1. Download the same URL once, with a generic User-Agent and nothing that identifies the shop:
   `curl -sS --max-time 60 -A "osm-boundary-fetch/1.0" -o delivery-zones.geojson '<URL above>'`
2. Check that each feature still has `name` and `osm_id`, then update the date, size, sha256 and the
   table above.
3. Run `php artisan db:seed --class=DeliveryZonesSeeder` (the deploy does it through `db:seed`): each zone
   is updated from the file by name.

A refresh does not recheck cached addresses: `geocodes.zone_id` keeps the zone found with the old
boundary until the cache entry is renewed (plan 8).
