import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { Bike, MapPin, RefreshCw, Navigation } from 'lucide-react';
import MapView from './MapView';

export default function RiderDashboard() {
  const [orders,setOrders]=useState([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [currentLocation,setCurrentLocation]=useState(null);
  const lastSentRef=useRef(0);
  const refresh=useCallback(async()=>{setBusy(true);try{const data=await api('/rider/orders');setOrders(data.orders||[]);setMessage('');}catch(error){setMessage(error.message);}finally{setBusy(false);}},[]);
  useEffect(()=>{refresh();},[refresh]);
  useEffect(()=>{const timer=window.setInterval(refresh,30000);return()=>window.clearInterval(timer);},[refresh]);

  const activeOrders=orders.filter(order=>order.status==='on_the_way');
  const activeOrderIds=activeOrders.map(order=>order._id||order.id).join(',');

  useEffect(()=>{
    if(!activeOrderIds)return undefined;
    if(!navigator.geolocation){setMessage('This device does not support GPS location sharing.');return undefined;}
    const watchId=navigator.geolocation.watchPosition(position=>{
      const coords={latitude:position.coords.latitude,longitude:position.coords.longitude};
      setCurrentLocation(coords);
      const now=Date.now();
      if(now-lastSentRef.current<15000)return;
      lastSentRef.current=now;
      activeOrders.forEach(order=>{
        api(`/rider/orders/${order._id||order.id}/location`,{method:'POST',body:coords})
          .catch(error=>setMessage(error.message));
      });
    },error=>setMessage(error.code===1?'Please allow location access to share your delivery position.':error.message),{enableHighAccuracy:true,maximumAge:5000,timeout:15000});
    setMessage('Live GPS sharing is active while this dashboard stays open.');
    return()=>navigator.geolocation.clearWatch(watchId);
  },[activeOrderIds]);

  const update=async(order,status)=>{try{await api(`/rider/orders/${order._id||order.id}/status`,{method:'PATCH',body:{status}});setMessage(`Delivery ${status.replaceAll('_',' ')}.`);await refresh();}catch(error){setMessage(error.message);}};
  const markers=[
    ...(currentLocation?[{latitude:currentLocation.latitude,longitude:currentLocation.longitude,label:'Your current rider location'}]:[]),
    ...activeOrders.filter(order=>order.deliveryLocation).map(order=>({latitude:order.deliveryLocation.latitude,longitude:order.deliveryLocation.longitude,label:`${order.orderCode} · customer destination`})),
  ];
  return <section className="dashboard"><div className="admin-heading"><div><span className="eyebrow">DELIVERY WORKSPACE</span><h1>Rider dashboard</h1><p>Manage assigned deliveries. GPS is shared only while a delivery is on the way and this page is open.</p></div><button className="add-btn" onClick={refresh} disabled={busy}><RefreshCw size={15}/> Refresh</button></div>
    {message&&<div className="admin-message" role="status">{message}</div>}
    {activeOrders.length>0&&<div className="panel rider-live-panel"><div className="drawer-head"><h2><Navigation size={17}/> Live delivery map</h2><span className="status">GPS sharing while active</span></div><MapView markers={markers} height={340} showLine/><small className="disclaimer">Keep this page open and allow location access. Tracking stops when the delivery is completed or you leave this page.</small></div>}
    {orders.length===0?<div className="panel"><Bike/><h2>No active deliveries</h2><p>Orders assigned to you and ready for collection will appear here.</p></div>:<div className="dash-columns">{orders.map(order=><article className="order-card" key={order._id||order.id}><span className="eyebrow">{order.orderCode}</span><h3>{order.status.replaceAll('_',' ')}</h3><p><MapPin size={14}/>{order.deliveryAddress}</p><p>Customer: {order.customer?.fullName} · {order.customer?.phone}</p><p>Pickup: {order.shop?.name} · {order.shop?.phone}</p><b>Total: KSh {Number(order.totalKes||0).toLocaleString('en-KE')}</b><div className="admin-actions">{order.status==='ready_for_pickup'&&<button className="primary-btn" onClick={()=>update(order,'picked_up')}>Confirm pickup</button>}{order.status==='picked_up'&&<button className="primary-btn" onClick={()=>update(order,'on_the_way')}>Start delivery</button>}{order.status==='on_the_way'&&<button className="primary-btn" onClick={()=>update(order,'delivered')}>Mark delivered</button>}</div></article>)}</div>}
  </section>;
}
