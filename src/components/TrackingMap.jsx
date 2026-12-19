import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'

const shopPoint = [-1.2148, 36.9038]
const customerPoint = [-1.2114, 36.9102]
const route = [shopPoint, [-1.2139,36.9050], [-1.2127,36.9070], [-1.2114,36.9102]]
const riderIcon = L.divIcon({ className: 'rider-marker', html: '<div class="rider-marker-inner">🛵</div>', iconSize: [42, 42], iconAnchor: [21, 21] })
const shopIcon = L.divIcon({ className: 'shop-marker', html: '<div class="shop-marker-inner">🥬</div>', iconSize: [36, 36], iconAnchor: [18, 18] })
function FitBounds() {
  const map = useMap()
  useEffect(() => { map.fitBounds([shopPoint, customerPoint], { padding: [35, 35] }) }, [map])
  return null
}
export default function TrackingMap({ compact = false }) {
  const [step, setStep] = useState(2)
  useEffect(() => {
    const timer = setInterval(() => setStep(s => (s + 1) % route.length), 4500)
    return () => clearInterval(timer)
  }, [])
  return <div className={`map-wrap ${compact ? 'map-compact' : ''}`}>
    <MapContainer center={customerPoint} zoom={15} scrollWheelZoom={false} zoomControl={!compact}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <FitBounds />
      <Marker position={shopPoint} icon={shopIcon}><Popup>Mama Akinyi Fresh Mart · Pickup</Popup></Marker>
      <Marker position={customerPoint}><Popup>Delivery destination · Githurai 45</Popup></Marker>
      <Marker position={route[step]} icon={riderIcon}><Popup>Demo rider location — not live GPS</Popup></Marker>
      <Polyline positions={[shopPoint, ...route.slice(1)]} pathOptions={{ color: '#16834a', weight: 5, opacity: .8, dashArray: '8 9' }} />
    </MapContainer>
    <div className="map-legend"><span><i className="dot shop-dot" /> Shop</span><span><i className="dot rider-dot" /> Rider (demo)</span><span><i className="dot destination-dot" /> Destination</span></div>
  </div>
}