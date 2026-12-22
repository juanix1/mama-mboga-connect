import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { Bike, MapPin, RefreshCw, Navigation } from 'lucide-react';
import MapView from './MapView';

export default function RiderDashboard() {
  const [orders,setOrders]=useState([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [currentLocation,setCurrentLocation]=useState(null);
  const [availability,setAvailability]=useState('offline');
  const lastSentRef=useRef(0);
  const lastProfileSentRef=useRef(0);
  const locationRef=useRef(null);
  const refresh=useCallback(async()=>{setBusy(true);try{const [data,profile]=await Promise.all([api('/rider/orders'),api('/rider/availability')]);setOrders(data.orders||[]);setAvailability(profile.availability||'offline');if(profile.location){setCurrentLocation(profile.location);locationRef.current=profile.location;}setMessage('');}catch(error){setMessage(error.message);}finally{setBusy(false);}},[]);
  useEffect(()=>{refresh();},[refresh]);
  useEffect(()=>{const timer=window.setInterval(refresh,30000);return()=>window.clearInterval(timer);},[refresh]);

  useEffect(()=>{
    if(!['available','busy'].includes(availability))return undefined;
    if(!navigator.geolocation){setMessage('GPS is required to stay available for automatic assignments.');return undefined;}
    const watchId=navigator.geolocation.watchPosition(position=>{
      const coords={latitude:position.coords.latitude,longitude:position.coords.longitude};
      setCurrentLocation(coords);
      locationRef.current=coords;
      const now=Date.now();
      if(now-lastProfileSentRef.current<15000)return;
      lastProfileSentRef.current=now;
      api('/rider/location',{method:'POST',body:coords}).catch(error=>setMessage(error.message));
    },error=>setMessage(error.code===1?'Allow location access to receive nearby delivery requests.':error.message),{enableHighAccuracy:true,maximumAge:10000,timeout:20000});
    const heartbeat=window.setInterval(()=>{if(locationRef.current)api('/rider/location',{method:'POST',body:locationRef.current}).catch(error=>setMessage(error.message));},60000);
    return()=>{navigator.geolocation.clearWatch(watchId);window.clearInterval(heartbeat);};
  },[availability]);

  const toggleAvailability=async()=>{
    if(availability==='busy')return setMessage('Complete your current delivery before going offline.');
    if(availability==='available'){
      try{await api('/rider/availability',{method:'PATCH',body:{isAvailable:false}});setAvailability('offline');setMessage('You are now offline.');}
      catch(error){setMessage(error.message);}
      return;
    }
    if(!navigator.geolocation)return setMessage('This device does not support GPS.');
    navigator.geolocation.getCurrentPosition(async position=>{
      const coords={latitude:position.coords.latitude,longitude:position.coords.longitude};
      try{const result=await api('/rider/availability',{method:'PATCH',body:{isAvailable:true,...coords}});setAvailability(result.availability||'available');setCurrentLocation(coords);locationRef.current=coords;setMessage('You are online. Nearby ready orders can now be assigned to you.');await refresh();}
      catch(error){setMessage(error.message);}
    },error=>setMessage(error.code===1?'Allow location access to go online.':error.message),{enableHighAccuracy:true,timeout:15000});
  };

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
  return <section className="dashboard"><div className="admin-heading"><div><span className="eyebrow">DELIVERY WORKSPACE</span><h1>Rider dashboard</h1><p>Go online to receive nearby deliveries. Keep GPS enabled while available.</p><span className="rider-availability">Availability: <b>{availability.replaceAll('_',' ')}</b></span></div><div className="admin-actions"><button className={availability==='available'?'danger-btn':'primary-btn'} onClick={toggleAvailability} disabled={availability==='busy'}>{availability==='available'?'Go offline':availability==='busy'?'On delivery':'Go online'}</button><button className="add-btn" onClick={refresh} disabled={busy}><RefreshCw size={15}/> Refresh</button></div></div>
    {message&&<div className="admin-message" role="status">{message}</div>}
    {activeOrders.length>0&&<div className="panel rider-live-panel"><div className="drawer-head"><h2><Navigation size={17}/> Live delivery map</h2><span className="status">GPS sharing while active</span></div><MapView markers={markers} height={340} showLine/><small className="disclaimer">Keep this page open and allow location access. Tracking stops when the delivery is completed or you leave this page.</small></div>}
    {orders.length===0?<div className="panel"><Bike/><h2>No active deliveries</h2><p>Orders assigned to you and ready for collection will appear here.</p></div>:<div className="dash-columns">{orders.map(order=><article className="order-card" key={order._id||order.id}><span className="eyebrow">{order.orderCode}</span><h3>{order.status.replaceAll('_',' ')}</h3><p><MapPin size={14}/>{order.deliveryAddress}</p><p>Customer: {order.customer?.fullName} · {order.customer?.phone}</p><p>Pickup: {order.shop?.name} · {order.shop?.phone}</p><b>Total: KSh {Number(order.totalKes||0).toLocaleString('en-KE')}</b><div className="admin-actions">{order.status==='ready_for_pickup'&&<button className="primary-btn" onClick={()=>update(order,'picked_up')}>Confirm pickup</button>}{order.status==='picked_up'&&<button className="primary-btn" onClick={()=>update(order,'on_the_way')}>Start delivery</button>}{order.status==='on_the_way'&&<button className="primary-btn" onClick={()=>update(order,'delivered')}>Mark delivered</button>}</div></article>)}</div>}
  </section>;
}
