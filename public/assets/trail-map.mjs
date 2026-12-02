import { milesBetween } from './lifecycle.mjs?v=11';

const OAHU = { longitude: -157.86, latitude: 21.46 };
const wrapLongitude = (value) => ((value + 180) % 360 + 360) % 360 - 180;
const normalizeName = value => value.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const distanceFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 });

export function createTrailMap(canvas, status, originKeyLabel) {
  let mapData;
  let countries = [];
  let originName = '';
  let route;
  let cityMarkers = [];
  let options;

  canvas.addEventListener('click', event => {
    const bounds = canvas.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const closest = cityMarkers.map(marker => ({ marker, distance: Math.hypot(x - marker.x, y - marker.y) }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (closest?.distance <= 13) options?.chooseCity?.(closest.marker.label);
  });

  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    cityMarkers = [];
    if (!width || !height) return;

    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    const pen = canvas.getContext('2d');
    if (!pen) return;
    pen.scale(density, density);
    pen.fillStyle = '#172f46';
    pen.fillRect(0, 0, width, height);

    const originKeys = [originName, ...originName.split(',')].map(normalizeName).filter(Boolean);
    const origin = originKeys.map(key => countries.find(({ names }) =>
      names.some(name => normalizeName(name) === key)
    )).find(Boolean);
    originKeyLabel.hidden = !origin;
    if (origin) originKeyLabel.textContent = `Origin · ${originName}`;
    // Fit the main country outline and Oʻahu. Outlying islands stay on the
    // basemap without forcing the viewport to include the whole world.
    const originRing = origin?.polygons.reduce((largest, polygon) =>
      polygon[0].length > largest.length ? polygon[0] : largest, []);
    let west = 0;
    let east = 0;
    let south = OAHU.latitude;
    let north = OAHU.latitude;
    let countryPoint;
    if (originRing?.length) {
      const anchor = wrapLongitude(originRing[0][0] - OAHU.longitude);
      let countryWest = Infinity;
      let countryEast = -Infinity;
      let countrySouth = Infinity;
      let countryNorth = -Infinity;
      for (const [longitude, latitude] of originRing) {
        const relative = anchor + wrapLongitude(longitude - OAHU.longitude - anchor);
        countryWest = Math.min(countryWest, relative);
        countryEast = Math.max(countryEast, relative);
        countrySouth = Math.min(countrySouth, latitude);
        countryNorth = Math.max(countryNorth, latitude);
        west = Math.min(west, relative);
        east = Math.max(east, relative);
        south = Math.min(south, latitude);
        north = Math.max(north, latitude);
      }
      countryPoint = [OAHU.longitude + (countryWest + countryEast) / 2, (countrySouth + countryNorth) / 2];
    }
    for (const point of [route?.point, route?.portPoint, ...(options?.cityChoices || []).map(site => site.point)].filter(Boolean)) {
      const relative = wrapLongitude(point[0] - OAHU.longitude);
      west = Math.min(west, relative);
      east = Math.max(east, relative);
      south = Math.min(south, point[1]);
      north = Math.max(north, point[1]);
    }
    const fitted = originRing?.length || route || options?.cityChoices?.length;
    const centerLon = fitted ? OAHU.longitude + (west + east) / 2 : -142;
    const centerLat = fitted ? (south + north) / 2 : 25;
    // Use one projected scale on both axes, true to scale near the center latitude.
    const longitudeScale = Math.cos(centerLat * Math.PI / 180);
    const scale = Math.min(
      (width - Math.min(52, width * 0.22)) / (Math.max(105, east - west) * longitudeScale),
      (height - Math.min(34, height * 0.2)) / Math.max(58, north - south),
    );
    const worldWidth = 360 * longitudeScale * scale;
    const x = (longitude) => width / 2 + wrapLongitude(longitude - centerLon) * longitudeScale * scale;
    const y = (latitude) => height / 2 + (centerLat - latitude) * scale;

    pen.beginPath();
    for (let lat = -80; lat <= 80; lat += 20) {
      pen.moveTo(0, y(lat));
      pen.lineTo(width, y(lat));
    }
    for (let lon = -180; lon < 180; lon += 20) {
      pen.moveTo(x(lon), 0);
      pen.lineTo(x(lon), height);
    }
    pen.strokeStyle = '#375066';
    pen.lineWidth = 0.65;
    pen.stroke();

    function paint(country, highlighted) {
      pen.fillStyle = highlighted ? '#ffb451' : '#a1adab';
      pen.strokeStyle = highlighted ? '#fff0cb' : '#536e76';
      pen.lineWidth = highlighted ? 1.15 : 0.45;
      for (const polygon of country.polygons) {
        pen.beginPath();
        // Draw wrapped copies so the map edge clips a polygon instead of joining it across the map.
        for (const offset of [-worldWidth, 0, worldWidth]) {
          const anchor = x(polygon[0][0][0]);
          for (const ring of polygon) {
            let previous = x(ring[0][0]);
            previous += Math.round((anchor - previous) / worldWidth) * worldWidth;
            pen.moveTo(previous + offset, y(ring[0][1]));
            for (const [longitude, latitude] of ring.slice(1)) {
              const projected = x(longitude);
              previous = projected + Math.round((previous - projected) / worldWidth) * worldWidth;
              pen.lineTo(previous + offset, y(latitude));
            }
            pen.closePath();
          }
        }
        pen.fill('evenodd');
        pen.stroke();
      }
    }

    for (const country of countries) if (country !== origin) paint(country, false);
    if (origin) paint(origin, true);

    function mapLabel(label, markerX, markerY, verticalOffset = 0) {
      pen.font = '600 12px system-ui, sans-serif';
      pen.textBaseline = 'middle';
      const onLeft = markerX + pen.measureText(label).width + 12 > width;
      pen.textAlign = onLeft ? 'right' : 'left';
      const labelX = markerX + (onLeft ? -8 : 8);
      pen.lineWidth = 3;
      pen.strokeStyle = '#172f46';
      pen.fillStyle = '#fff3d9';
      pen.strokeText(label, labelX, markerY + verticalOffset);
      pen.fillText(label, labelX, markerY + verticalOffset);
    }

    if (route) {
      const points = [route.point, route.portPoint, [OAHU.longitude, OAHU.latitude]].filter(Boolean);
      pen.beginPath();
      pen.setLineDash([4, 4]);
      pen.moveTo(x(points[0][0]), y(points[0][1]));
      for (const [lon, lat] of points.slice(1)) pen.lineTo(x(lon), y(lat));
      pen.strokeStyle = '#fff1ce';
      pen.lineWidth = 1.5;
      pen.stroke();
      pen.setLineDash([]);
      const originX = x(route.point[0]);
      const originY = y(route.point[1]);
      if (route.portPoint) {
        const portX = x(route.portPoint[0]);
        const portY = y(route.portPoint[1]);
        pen.fillStyle = '#e4f0ed';
        pen.fillRect(portX - 2, portY - 2, 4, 4);
        if (Math.hypot(originX - portX, originY - portY) > 10) mapLabel(route.port.split(' / ').at(-1), portX, portY, 9);
      }
      {
        pen.beginPath();
        pen.arc(originX, originY, 6, 0, Math.PI * 2);
        pen.fillStyle = '#ffb451';
        pen.fill();
        mapLabel(route.city || route.port?.split(' / ').at(-1) || route.country, originX, originY, -12);
      }
    }
      for (const choice of options?.cityChoices || []) {
        const marker = { x: x(choice.point[0]), y: y(choice.point[1]), label: choice.label };
        if (marker.x < 5 || marker.x > width - 5 || marker.y < 5 || marker.y > height - 5 ||
            route?.city === choice.city) continue;
        pen.beginPath();
        pen.arc(marker.x, marker.y, 5, 0, Math.PI * 2);
        pen.strokeStyle = '#fff3d9';
        pen.lineWidth = 2;
        pen.stroke();
        cityMarkers.push(marker);
        mapLabel(choice.city, marker.x, marker.y, -10);
      }
    canvas.style.cursor = cityMarkers.length ? 'pointer' : '';
    const markerX = x(OAHU.longitude);
    const markerY = y(OAHU.latitude);
    pen.beginPath();
    pen.arc(markerX, markerY, 4.5, 0, Math.PI * 2);
    pen.fillStyle = '#fff3d9';
    pen.fill();
    pen.strokeStyle = '#172f46';
    pen.lineWidth = 2;
    pen.stroke();
    pen.font = '600 13px system-ui, sans-serif';
    pen.textBaseline = 'middle';
    const labelOnLeft = markerX + pen.measureText('Oʻahu').width + 14 > width;
    pen.textAlign = labelOnLeft ? 'right' : 'left';
    const labelX = markerX + (labelOnLeft ? -10 : 10);
    pen.lineWidth = 3;
    pen.strokeText('Oʻahu', labelX, markerY);
    pen.fillText('Oʻahu', labelX, markerY);

    if (route) {
      originKeyLabel.hidden = false;
      const site = route.city ? (route.factory ? 'Factory city' : 'Origin city') + ' · ' + route.city : '';
      const hub = route.port && !route.distanceProxy ? 'Shipping hub · ' + route.port : '';
      originKeyLabel.textContent = [route.reviewOnly ? 'Possible origin · ' + originName : 'Scenario origin · ' + originName, site, hub].filter(Boolean).join(' | ');
    }
    canvas.setAttribute('aria-label', route
      ? `Modeled route from ${route.label} to Oʻahu`
      : origin
      ? `Regional map with ${originName} highlighted and Oʻahu marked as the destination`
      : 'Pacific map with Oʻahu marked as the destination');
    const distancePoint = route?.point || countryPoint;
    const distanceOrigin = route?.city || route?.port || (route ? route.label : 'the approximate center of the mapped origin');
    const directDistance = distancePoint
      ? `About ${distanceFormat.format(milesBetween(distancePoint, [OAHU.longitude, OAHU.latitude]))} mi from ${distanceOrigin} to Oʻahu in a straight line.`
      : '';
    status.textContent = route ? `${route.distance}. Distances are modeled. ${directDistance}`.trim() : origin
      ? `${directDistance} The shipment route is unverified.`
      : originName ? 'The reported origin could not be matched on the map.' : 'Showing Oʻahu. The origin is unknown.';
  }

  new ResizeObserver(draw).observe(canvas);
  return async (country, modeledRoute, markerOptions = modeledRoute) => {
    originName = country;
    route = modeledRoute;
    options = markerOptions;
    cityMarkers = [];
    originKeyLabel.hidden = true;
    try {
      mapData ||= fetch('/assets/world-countries.json').then((response) => {
        if (!response.ok) throw new Error('Basemap unavailable');
        return response.json();
      });
      countries = await mapData;
      draw();
    } catch {
      mapData = undefined;
      status.textContent = 'Basemap unavailable.';
    }
  };
}
