import { useEffect, useRef } from 'react';

const DEFAULT_CENTER = [-1.2078, 36.9075]; // Approximate Githurai 45 neighbourhood centre.

export default function MapView({ markers = [], center = DEFAULT_CENTER, zoom = 14, onPick, height = 360, className = '', showLine = false }) {
  const hostRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const pickMarkerRef = useRef(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (!hostRef.current || !window.L || mapRef.current) return undefined;
    const map = window.L.map(hostRef.current, { scrollWheelZoom: true }).setView(center, zoom);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    const layer = window.L.layerGroup().addTo(map);
    map.on('click', event => {
      if (onPickRef.current) onPickRef.current({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    });
    mapRef.current = map;
    layerRef.current = layer;
    const resize = () => map.invalidateSize();
    window.setTimeout(resize, 150);
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer || !window.L) return;
    layer.clearLayers();
    let bounds = [];
    markers.filter(item => Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude))).forEach(item => {
      const point = [Number(item.latitude), Number(item.longitude)];
      const marker = window.L.marker(point, { draggable: Boolean(item.draggable) }).addTo(layer);
      if (item.label) marker.bindPopup(String(item.label));
      if (item.draggable && onPickRef.current) {
        marker.on('dragend', event => {
          const p = event.target.getLatLng();
          onPickRef.current({ latitude: p.lat, longitude: p.lng });
        });
        pickMarkerRef.current = marker;
      }
      bounds.push(point);
    });
    let active = true;
    if (showLine && bounds.length === 2) {
      const coordinates = bounds.map(([lat, lng]) => `${lng},${lat}`).join(';');
      fetch(`https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson`)
        .then(response => response.ok ? response.json() : Promise.reject(new Error('Route service unavailable')))
        .then(data => {
          if (!active) return;
          const route = data.routes?.[0]?.geometry;
          if (route) window.L.geoJSON(route, { style: { color: '#23834b', weight: 5, opacity: 0.8 } }).addTo(layer);
          else window.L.polyline(bounds, { color: '#23834b', weight: 4, opacity: 0.65, dashArray: '8 8' }).addTo(layer);
        })
        .catch(() => {
          if (active) window.L.polyline(bounds, { color: '#23834b', weight: 4, opacity: 0.65, dashArray: '8 8' }).addTo(layer);
        });
    }
    if (bounds.length > 0 && !onPickRef.current) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    else if (bounds.length > 0 && markers.length > 1) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    else if (bounds.length === 0) map.setView(center, zoom);
    return () => { active = false; };
  }, [markers, center, zoom, showLine]);

  return <div className={`map-wrap ${className}`} style={{ height }}><div ref={hostRef} className="leaflet-map" aria-label="Interactive delivery map" /></div>;
}
