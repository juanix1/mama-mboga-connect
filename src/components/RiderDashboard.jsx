import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Bike, MapPin, RefreshCw } from 'lucide-react';

export default function RiderDashboard() {
  const [orders,setOrders]=useState([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const refresh=useCallback(async()=>{setBusy(true);try{const data=await api('/rider/orders');setOrders(data.orders||[]);setMessage('');}catch(error){setMessage(error.message);}finally{setBusy(false);}},[]);
  useEffect(()=>{refresh();},[refresh]);
  const update=async(order,status)=>{try{await api(`/rider/orders/${order._id || order.id}/status`,{method:'PATCH',body:{status}});setMessage(`Delivery ${status.replaceAll('_',' ')}.`);await refresh();}catch(error){setMessage(error.message);}};
  const shareLocation=async order=>{if(!navigator.geolocation)return setMessage('Location sharing is not supported on this device.');setMessage('Getting your location…');navigator.geolocation.getCurrentPosition(async position=>{try{await api(`/rider/orders/${order._id || order.id}/location`,{method:'POST',body:{latitude:position.coords.latitude,longitude:position.coords.longitude}});setMessage('Location shared with the customer.');}catch(error){setMessage(error.message);}},error=>setMessage(error.message),{enableHighAccuracy:true,timeout:10000});};
  return <section className="dashboard"><div className="admin-heading"><div><span className="eyebrow">DELIVERY WORKSPACE</span><h1>Rider dashboard</h1><p>Manage your assigned Githurai 45 deliveries.</p></div><button className="add-btn" onClick={refresh} disabled={busy}><RefreshCw size={15}/> Refresh</button></div>
    {message&&<div className="admin-message" role="status">{message}</div>}
    {orders.length===0?<div className="panel"><Bike/><h2>No active deliveries</h2><p>Orders assigned to you and ready for collection will appear here.</p></div>:<div className="dash-columns">{orders.map(order=><article className="order-card" key={order._id || order.id}><span className="eyebrow">{order.orderCode}</span><h3>{order.status.replaceAll('_',' ')}</h3><p><MapPin size={14}/>{order.deliveryAddress}</p><p>Customer: {order.customer?.fullName} · {order.customer?.phone}</p><p>Pickup: {order.shop?.name} · {order.shop?.phone}</p><b>Total: KSh {Number(order.totalKes||0).toLocaleString('en-KE')}</b><div className="admin-actions">{order.status==='ready_for_pickup'&&<button className="primary-btn" onClick={()=>update(order,'picked_up')}>Confirm pickup</button>}{order.status==='picked_up'&&<button className="primary-btn" onClick={()=>update(order,'on_the_way')}>Start delivery</button>}{order.status==='on_the_way'&&<><button className="add-btn" onClick={()=>shareLocation(order)}>Share my location</button><button className="primary-btn" onClick={()=>update(order,'delivered')}>Mark delivered</button></>}</div></article>)}</div>}
  </section>;
}
